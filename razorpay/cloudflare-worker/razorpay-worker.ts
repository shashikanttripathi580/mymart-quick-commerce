/**
 * Standalone Production Cloudflare Worker for Razorpay Payments
 * Keep isolated in razorpay/cloudflare-worker/ so it can be deployed independently.
 *
 * Required Cloudflare Worker Secrets:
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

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

    if (url.pathname === '/api/razorpay/create-order' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          items?: Array<{ product_id: string; quantity: number }>;
          address_id?: string;
        };
        if (!body.items?.length) {
          return json({ error: 'Order items are required' }, 400);
        }

        // Fetch store_settings & product prices directly from Supabase
        const [settingsRes, productsRes] = await Promise.all([
          fetch(`${env.SUPABASE_URL}/rest/v1/store_settings?select=*&limit=1`, {
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            },
          }),
          fetch(`${env.SUPABASE_URL}/rest/v1/products?select=id,name,selling_price_paise,stock_quantity,is_active`, {
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            },
          }),
        ]);

        const settingsArr = (await settingsRes.json()) as Array<any>;
        const productsArr = (await productsRes.json()) as Array<any>;
        const settings = settingsArr?.[0];
        if (!settings?.is_store_open) {
          return json({ error: 'Store is currently closed' }, 400);
        }

        let subtotal = 0;
        for (const item of body.items) {
          const prod = productsArr.find((p) => p.id === item.product_id);
          if (!prod || !prod.is_active) {
            return json({ error: `Product ${item.product_id} unavailable` }, 400);
          }
          if (prod.stock_quantity < item.quantity) {
            return json({ error: `Insufficient stock for ${prod.name}` }, 400);
          }
          subtotal += prod.selling_price_paise * item.quantity;
        }

        if (subtotal < settings.minimum_order_paise) {
          return json({ error: 'Order is below minimum order value' }, 400);
        }

        const deliveryFee =
          subtotal >= settings.free_delivery_threshold_paise ? 0 : settings.delivery_fee_paise;
        const totalPaise = subtotal + deliveryFee;

        const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: totalPaise,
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
          key_id: env.RAZORPAY_KEY_ID,
          store_name: settings.store_name || 'Mega Mart',
          order: rzpOrder,
          breakdown: {
            subtotal_paise: subtotal,
            delivery_fee_paise: deliveryFee,
            total_paise: totalPaise,
          },
        });
      } catch (err: any) {
        return json({ error: err?.message || 'Unexpected error' }, 500);
      }
    }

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

        const rpcRes = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/place_razorpay_order`, {
          method: 'POST',
          headers: {
            apikey: env.SUPABASE_SERVICE_ROLE_KEY,
            Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_user_id: body.user_id,
            p_address_id: body.address_id,
            p_items: body.items,
            p_razorpay_order_id: body.razorpay_order_id,
            p_razorpay_payment_id: body.razorpay_payment_id,
            p_razorpay_signature: body.razorpay_signature,
          }),
        });

        const rpcData = await rpcRes.json();
        if (!rpcRes.ok) {
          return json({ error: rpcData?.message || 'Order creation failed' }, 400);
        }

        return json({ success: true, ...rpcData }, 201);
      } catch (err: any) {
        return json({ error: err?.message || 'Verification failed' }, 500);
      }
    }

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
      return json({ received: true });
    }

    return json({ error: 'Not found' }, 404);
  },
};
