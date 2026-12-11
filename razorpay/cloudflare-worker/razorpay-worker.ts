/**
 * Standalone Production Cloudflare Worker for Razorpay Payments
 * Keep isolated in razorpay/cloudflare-worker/ so it can be deployed independently.
 *
 * Required Cloudflare Worker Secrets (`npx wrangler secret put <NAME>`):
 * - RAZORPAY_KEY_ID
 * - RAZORPAY_KEY_SECRET
 * - RAZORPAY_WEBHOOK_SECRET
 * - SUPABASE_URL
 * - SUPABASE_SERVICE_ROLE_KEY
 */

export interface Env {
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Razorpay-Signature',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders },
  });
}

async function hmacSha256Hex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function encodeNotesItems(items: Array<{ product_id: string; quantity: number }>): Record<string, string> {
  const compact = JSON.stringify(items.map((i) => [i.product_id, i.quantity]));
  const notes: Record<string, string> = {};
  for (let idx = 0; idx < compact.length; idx += 240) {
    notes[`items_${Math.floor(idx / 240)}`] = compact.slice(idx, idx + 240);
  }
  return notes;
}

function decodeNotesItems(notes: Record<string, string> | undefined): Array<{ product_id: string; quantity: number }> {
  if (!notes) return [];
  const chunks: string[] = [];
  for (let i = 0; i < 10; i++) {
    const val = notes[`items_${i}`];
    if (!val) break;
    chunks.push(val);
  }
  if (chunks.length === 0) return [];
  try {
    const parsed = JSON.parse(chunks.join('')) as Array<[string, number]>;
    return parsed.map(([product_id, quantity]) => ({ product_id, quantity }));
  } catch {
    return [];
  }
}

async function validateCheckoutAndComputeTotal(
  env: Env,
  items: Array<{ product_id: string; quantity: number }>,
  userId?: string,
  addressId?: string
): Promise<{
  ok: true;
  subtotal: number;
  deliveryFee: number;
  totalPaise: number;
  storeName: string;
  address?: any;
} | { ok: false; status: number; error: string }> {
  if (!items || items.length === 0) {
    return { ok: false, status: 400, error: 'Order items are required' };
  }

  const headers = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  };

  const requests: Promise<Response>[] = [
    fetch(`${env.SUPABASE_URL}/rest/v1/store_settings?select=*&limit=1`, { headers }),
    fetch(
      `${env.SUPABASE_URL}/rest/v1/products?select=id,name,selling_price_paise,stock_quantity,is_active`,
      { headers }
    ),
  ];

  if (addressId && userId) {
    requests.push(
      fetch(
        `${env.SUPABASE_URL}/rest/v1/customer_addresses?id=eq.${encodeURIComponent(addressId)}&user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
        { headers }
      )
    );
  }

  const [settingsRes, productsRes, addressRes] = await Promise.all(requests);
  const settingsArr = (await settingsRes.json()) as Array<any>;
  const productsArr = (await productsRes.json()) as Array<any>;
  const settings = settingsArr?.[0];

  if (!settings?.is_store_open) {
    return { ok: false, status: 400, error: 'Store is currently closed' };
  }

  let address: any;
  if (addressRes) {
    const addrArr = (await addressRes.json()) as Array<any>;
    address = addrArr?.[0];
    if (!address) {
      return { ok: false, status: 400, error: 'Delivery address not found for user' };
    }
    if (Array.isArray(settings.serviceable_pincodes) && !settings.serviceable_pincodes.includes(address.pincode)) {
      return { ok: false, status: 400, error: `PIN code ${address.pincode} is not serviceable` };
    }
  }

  let subtotal = 0;
  for (const item of items) {
    const prod = productsArr.find((p) => p.id === item.product_id);
    if (!prod || !prod.is_active) {
      return { ok: false, status: 400, error: `Product ${item.product_id} unavailable` };
    }
    if (prod.stock_quantity < item.quantity) {
      return { ok: false, status: 400, error: `Insufficient stock for ${prod.name}` };
    }
    subtotal += prod.selling_price_paise * item.quantity;
  }

  if (subtotal < settings.minimum_order_paise) {
    return { ok: false, status: 400, error: 'Order is below minimum order value' };
  }

  const deliveryFee =
    subtotal >= settings.free_delivery_threshold_paise ? 0 : settings.delivery_fee_paise;
  const totalPaise = subtotal + deliveryFee;

  return {
    ok: true,
    subtotal,
    deliveryFee,
    totalPaise,
    storeName: settings.store_name || 'Mega Mart',
    address,
  };
}

async function placeSupabaseRazorpayOrder(
  env: Env,
  params: {
    user_id: string;
    address_id: string;
    items: Array<{ product_id: string; quantity: number }>;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }
) {
  const rpcRes = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/place_razorpay_order`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_user_id: params.user_id,
      p_address_id: params.address_id,
      p_items: params.items,
      p_razorpay_order_id: params.razorpay_order_id,
      p_razorpay_payment_id: params.razorpay_payment_id,
      p_razorpay_signature: params.razorpay_signature,
    }),
  });

  const rpcData = (await rpcRes.json().catch(() => ({}))) as any;
  return { ok: rpcRes.ok, data: rpcData };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    if ((url.pathname === '/health' || url.pathname === '/api/health') && request.method === 'GET') {
      return json({ status: 'ok', service: 'mymart-razorpay-worker', timestamp: new Date().toISOString() });
    }

    if (url.pathname === '/api/razorpay/config' && request.method === 'GET') {
      const configured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
      return json({
        enabled: configured,
        configured,
        mode: configured ? 'razorpay' : 'disabled',
        key_id: configured ? env.RAZORPAY_KEY_ID : null,
        currency: 'INR',
        webhook_configured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
      });
    }

    // Standard Checkout Order Creation (Web Checkout)
    if (url.pathname === '/api/razorpay/create-order' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          items?: Array<{ product_id: string; quantity: number }>;
          address_id?: string;
          user_id?: string;
        };
        const check = await validateCheckoutAndComputeTotal(
          env,
          body.items || [],
          body.user_id,
          body.address_id
        );
        if (!check.ok) return json({ error: check.error }, check.status);

        const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: check.totalPaise,
            currency: 'INR',
            receipt: `rcpt_${Date.now()}`,
          }),
        });

        const rzpOrder = await rzpRes.json();
        if (!rzpRes.ok) {
          return json({ error: 'Failed to create Razorpay order', details: rzpOrder }, 502);
        }

        return json({
          success: true,
          mode: 'razorpay',
          source: 'supabase',
          key_id: env.RAZORPAY_KEY_ID,
          store_name: check.storeName,
          order: rzpOrder,
          breakdown: {
            subtotal_paise: check.subtotal,
            delivery_fee_paise: check.deliveryFee,
            total_paise: check.totalPaise,
          },
        });
      } catch (err: any) {
        return json({ error: err?.message || 'Unexpected error' }, 500);
      }
    }

    // Mobile OTA-Compatible Hosted Payment Link Creation
    if (url.pathname === '/api/razorpay/create-payment-link' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          items?: Array<{ product_id: string; quantity: number }>;
          address_id?: string;
          user_id?: string;
        };

        if (!body.user_id || !body.address_id) {
          return json({ error: 'user_id and address_id are required' }, 400);
        }

        const check = await validateCheckoutAndComputeTotal(
          env,
          body.items || [],
          body.user_id,
          body.address_id
        );
        if (!check.ok) return json({ error: check.error }, check.status);

        const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
        const notes = {
          user_id: body.user_id,
          address_id: body.address_id,
          ...encodeNotesItems(body.items || []),
        };

        const rzpRes = await fetch('https://api.razorpay.com/v1/payment_links', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: check.totalPaise,
            currency: 'INR',
            description: `${check.storeName} Grocery Order`,
            customer: {
              name: check.address?.full_name || 'Customer',
              contact: check.address?.phone || undefined,
            },
            notify: { sms: false, email: false },
            reminder_enable: false,
            notes,
          }),
        });

        const linkData = (await rzpRes.json().catch(() => ({}))) as any;
        if (!rzpRes.ok || !linkData?.short_url) {
          return json(
            { error: linkData?.error?.description || 'Failed to create Razorpay payment link' },
            502
          );
        }

        return json({
          success: true,
          payment_link_id: linkData.id,
          short_url: linkData.short_url,
          amount_paise: check.totalPaise,
        });
      } catch (err: any) {
        return json({ error: err?.message || 'Unexpected error' }, 500);
      }
    }

    // Check Mobile Payment Link Status & Finalize Order Idempotently
    if (url.pathname === '/api/razorpay/payment-link-status' && request.method === 'GET') {
      try {
        const linkId = (url.searchParams.get('id') || '').trim();
        if (!linkId) return json({ error: 'Missing payment link id' }, 400);

        const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
        const rzpRes = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(linkId)}`, {
          headers: { Authorization: `Basic ${auth}` },
        });
        const linkData = (await rzpRes.json().catch(() => ({}))) as any;
        if (!rzpRes.ok) {
          return json({ error: linkData?.error?.description || 'Could not fetch payment link status' }, 502);
        }

        if (linkData.status !== 'paid') {
          return json({ paid: false, status: linkData.status });
        }

        const userId = linkData.notes?.user_id;
        const addressId = linkData.notes?.address_id;
        const items = decodeNotesItems(linkData.notes);
        const paymentId = linkData.payments?.[0]?.payment_id || linkData.id;
        const orderRef = linkData.order_id || linkData.id;

        if (!userId || !addressId || items.length === 0) {
          return json({ paid: true, error: 'Missing order metadata on payment link' }, 400);
        }

        const placed = await placeSupabaseRazorpayOrder(env, {
          user_id: userId,
          address_id: addressId,
          items,
          razorpay_order_id: orderRef,
          razorpay_payment_id: paymentId,
          razorpay_signature: 'razorpay_payment_link_verified',
        });

        if (!placed.ok) {
          return json({ paid: true, error: placed.data?.message || 'Order finalization failed' }, 400);
        }

        return json({ paid: true, ...placed.data });
      } catch (err: any) {
        return json({ error: err?.message || 'Status check failed' }, 500);
      }
    }

    // Verify Standard Web Checkout Payment
    if (url.pathname === '/api/razorpay/verify-payment' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
          user_id?: string;
          address_id?: string;
          items?: Array<{ product_id: string; quantity: number }>;
        };

        if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
          return json({ error: 'Missing Razorpay verification fields' }, 400);
        }

        const expected = await hmacSha256Hex(
          env.RAZORPAY_KEY_SECRET,
          `${body.razorpay_order_id}|${body.razorpay_payment_id}`
        );

        if (!timingSafeEqualStr(expected, body.razorpay_signature.trim())) {
          return json({ error: 'Invalid Razorpay signature' }, 400);
        }

        const placed = await placeSupabaseRazorpayOrder(env, {
          user_id: body.user_id || '',
          address_id: body.address_id || '',
          items: body.items || [],
          razorpay_order_id: body.razorpay_order_id,
          razorpay_payment_id: body.razorpay_payment_id,
          razorpay_signature: body.razorpay_signature,
        });

        if (!placed.ok) {
          return json({ error: placed.data?.message || 'Order creation failed' }, 400);
        }

        return json({ success: true, ...placed.data }, 201);
      } catch (err: any) {
        return json({ error: err?.message || 'Verification failed' }, 500);
      }
    }

    // Razorpay Webhook Listener (payment_link.paid & payment.captured)
    if (url.pathname === '/api/razorpay/webhook' && request.method === 'POST') {
      if (!env.RAZORPAY_WEBHOOK_SECRET) {
        return json({ error: 'Webhook secret not configured' }, 500);
      }
      const rawBody = await request.text();
      const sig = request.headers.get('x-razorpay-signature') || '';
      const expected = await hmacSha256Hex(env.RAZORPAY_WEBHOOK_SECRET, rawBody);
      if (!timingSafeEqualStr(expected, sig.trim())) {
        return json({ error: 'Invalid webhook signature' }, 400);
      }

      try {
        const event = JSON.parse(rawBody) as any;
        if (event?.event === 'payment_link.paid') {
          const link = event?.payload?.payment_link?.entity;
          const payment = event?.payload?.payment?.entity;
          const userId = link?.notes?.user_id;
          const addressId = link?.notes?.address_id;
          const items = decodeNotesItems(link?.notes);
          if (userId && addressId && items.length > 0) {
            await placeSupabaseRazorpayOrder(env, {
              user_id: userId,
              address_id: addressId,
              items,
              razorpay_order_id: payment?.order_id || link.order_id || link.id,
              razorpay_payment_id: payment?.id || link.id,
              razorpay_signature: 'webhook_verified',
            });
          }
        }
      } catch {
        // Always acknowledge verified webhook cleanly
      }

      return json({ received: true });
    }

    return json({ error: 'Not found' }, 404);
  },
};
