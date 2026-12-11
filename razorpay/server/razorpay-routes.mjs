import crypto from 'crypto';
import { loadRootEnv } from './env-loader.mjs';
import {
  getRazorpayConfig,
  computeOrderTotals,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  createSimulatedPaymentSuccess,
} from './razorpay-service.mjs';

loadRootEnv();

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

function ensureSessionStore(db) {
  if (!db.razorpay_sessions || typeof db.razorpay_sessions !== 'object') {
    db.razorpay_sessions = {};
  }
  return db.razorpay_sessions;
}

/**
 * When frontend loads products from Supabase (which may have UUIDs not in local store.json),
 * safely fetch authoritative product prices & store_settings from Supabase REST API.
 */
async function resolveCatalogSource(db, items) {
  const localProducts = Array.isArray(db?.products) ? db.products : [];
  const allLocal = Array.isArray(items) && items.every((i) => localProducts.some((p) => p.id === i.product_id));
  if (allLocal) {
    return { source: 'local', catalogDb: db };
  }

  const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  if (!supabaseUrl || !supabaseKey || supabaseUrl.includes('placeholder')) {
    return { source: 'local', catalogDb: db };
  }

  try {
    const ids = items.map((i) => i.product_id).filter(Boolean);
    const idFilter = ids.map((id) => `"${String(id).replace(/[^a-zA-Z0-9-]/g, '')}"`).join(',');
    const [prodRes, setRes] = await Promise.all([
      fetch(`${supabaseUrl}/rest/v1/products?id=in.(${idFilter})&select=id,name,selling_price_paise,stock_quantity,is_active,unit_label,image_urls`, {
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      }),
      fetch(`${supabaseUrl}/rest/v1/store_settings?select=*&limit=1`, {
        headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` },
      }),
    ]);

    if (prodRes.ok) {
      const supaProducts = await prodRes.json();
      const supaSettingsArr = setRes.ok ? await setRes.json() : [];
      if (Array.isArray(supaProducts) && supaProducts.length > 0) {
        return {
          source: 'supabase',
          catalogDb: {
            store_settings: supaSettingsArr?.[0] || db.store_settings || {},
            products: supaProducts,
          },
        };
      }
    }
  } catch (err) {
    console.warn('[Razorpay] Supabase catalog lookup failed, falling back to local DB:', err.message);
  }

  return { source: 'local', catalogDb: db };
}

/**
 * Isolated HTTP router for `/api/razorpay/*`.
 * Returns `true` if the route was handled, `false` otherwise so existing routes stay untouched.
 */
export async function handleRazorpayRoutes(
  req,
  res,
  pathname,
  method,
  { db, saveDB, broadcastEvent, parseBody, sendJson }
) {
  if (!pathname.startsWith('/api/razorpay')) {
    return false;
  }

  // 1. GET /api/razorpay/config
  if (pathname === '/api/razorpay/config' && method === 'GET') {
    return sendJson(res, 200, getRazorpayConfig()), true;
  }

  const config = getRazorpayConfig();
  if (!config.enabled) {
    return sendJson(res, 503, { error: 'Razorpay payments are currently disabled.' }), true;
  }

  // 2. POST /api/razorpay/create-order
  if (pathname === '/api/razorpay/create-order' && method === 'POST') {
    const body = await parseBody(req);
    const { items, address, user_id = 'cust-demo' } = body;

    if (!address) {
      return sendJson(res, 400, { error: 'Delivery address is required' }), true;
    }

    const { source, catalogDb } = await resolveCatalogSource(db, items);
    const calc = computeOrderTotals(catalogDb, items);
    if (!calc.ok) {
      return sendJson(res, calc.status || 400, { error: calc.error }), true;
    }

    const receipt = `rcpt_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    const rzpOrder = await createRazorpayOrder({
      amountPaise: calc.total_paise,
      currency: 'INR',
      receipt,
      notes: {
        user_id: String(user_id),
        customer_name: String(address.recipient_name || address.full_name || 'Customer'),
        pincode: String(address.pincode || ''),
      },
    });

    const sessions = ensureSessionStore(db);
    sessions[rzpOrder.id] = {
      razorpay_order_id: rzpOrder.id,
      source,
      user_id,
      address,
      items: items.map((i) => ({ product_id: i.product_id, quantity: Number(i.quantity) })),
      subtotal_paise: calc.subtotal_paise,
      delivery_fee_paise: calc.delivery_fee_paise,
      total_paise: calc.total_paise,
      created_at: new Date().toISOString(),
    };
    saveDB(db);

    return (
      sendJson(res, 201, {
        success: true,
        mode: config.mode,
        source,
        key_id: config.key_id,
        store_name: catalogDb.store_settings?.store_name || db.store_settings?.store_name || 'Mega Mart',
        order: rzpOrder,
        breakdown: {
          subtotal_paise: calc.subtotal_paise,
          delivery_fee_paise: calc.delivery_fee_paise,
          total_paise: calc.total_paise,
        },
      }),
      true
    );
  }

  // 3. POST /api/razorpay/simulate-pay (Local test helper only when no live keys are set)
  if (pathname === '/api/razorpay/simulate-pay' && method === 'POST') {
    if (config.mode !== 'simulation') {
      return (
        sendJson(res, 403, {
          error: 'Simulated payment is disabled because live/test Razorpay API keys are configured.',
        }),
        true
      );
    }

    const body = await parseBody(req);
    const result = createSimulatedPaymentSuccess({
      razorpay_order_id: body.razorpay_order_id,
    });
    return sendJson(res, 200, { success: true, ...result }), true;
  }

  // 4. POST /api/razorpay/verify-payment
  if (pathname === '/api/razorpay/verify-payment' && method === 'POST') {
    const body = await parseBody(req);
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      items: fallbackItems,
      address: fallbackAddress,
      user_id: fallbackUserId,
    } = body;

    // Idempotency check: if order already recorded for this razorpay_order_id, return it
    const existingOrder = db.orders.find((o) => o.razorpay_order_id === razorpay_order_id);
    if (existingOrder) {
      return (
        sendJson(res, 200, {
          success: true,
          idempotent: true,
          order_id: existingOrder.id,
          order_number: existingOrder.order_number,
          order: existingOrder,
        }),
        true
      );
    }

    // Verify cryptographic HMAC-SHA256 signature
    const sigCheck = verifyPaymentSignature({
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    });

    if (!sigCheck.valid) {
      return (
        sendJson(res, 400, {
          error: `Payment verification failed: ${sigCheck.reason || 'Invalid signature'}`,
        }),
        true
      );
    }

    const sessions = ensureSessionStore(db);
    const pendingSession = sessions[razorpay_order_id];
    const orderItemsInput = pendingSession?.items || fallbackItems;
    const orderAddress = pendingSession?.address || fallbackAddress;
    const orderUserId = pendingSession?.user_id || fallbackUserId || 'cust-demo';

    if (!orderAddress) {
      return sendJson(res, 400, { error: 'Delivery address missing for payment verification' }), true;
    }

    // Re-validate stock and compute authoritative totals
    const { source, catalogDb } = await resolveCatalogSource(db, orderItemsInput);
    const calc = computeOrderTotals(catalogDb, orderItemsInput);
    if (!calc.ok) {
      return sendJson(res, calc.status || 400, { error: calc.error }), true;
    }

    if (pendingSession && calc.total_paise !== pendingSession.total_paise) {
      return (
        sendJson(res, 400, {
          error: 'Order total changed during checkout. Please contact support for refund.',
        }),
        true
      );
    }

    // Atomically decrement stock in local DB when order is local
    if (source === 'local') {
      for (const item of orderItemsInput) {
        const product = db.products.find((p) => p.id === item.product_id);
        if (product) {
          product.stock_quantity -= Number(item.quantity);
          product.updated_at = new Date().toISOString();
        }
      }
    }

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const orderNumber = `MYM-${dateStr}-${randomNum}`;
    const newOrderId = `ord-${Date.now()}`;

    const verifiedItemsWithIds = calc.verifiedItems.map((vi) => ({
      id: `item-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      ...vi,
    }));

    const orderItemsSnapshots = verifiedItemsWithIds.map((vi) => ({
      id: vi.id,
      order_id: newOrderId,
      product_id: vi.product_id,
      product_name_snapshot: vi.product_name,
      product_image_snapshot: vi.product_image_url,
      unit_label_snapshot: vi.unit_label,
      unit_price_paise: vi.price_paise,
      quantity: vi.quantity,
      line_total_paise: vi.subtotal_paise,
    }));

    const normalizedAddressSnapshot = {
      ...orderAddress,
      full_name: orderAddress.full_name || orderAddress.recipient_name || 'Customer',
      phone: orderAddress.phone || '+919999999999',
      house_number: orderAddress.house_number || orderAddress.flat_house || '',
      street: orderAddress.street || orderAddress.street_address || '',
      area: orderAddress.area || orderAddress.area_locality || '',
      landmark: orderAddress.landmark || null,
      city: orderAddress.city || '',
      state: orderAddress.state || '',
      pincode: orderAddress.pincode || '',
    };

    const newOrder = {
      id: newOrderId,
      order_number: orderNumber,
      user_id: orderUserId,
      customer_name: normalizedAddressSnapshot.full_name,
      customer_phone: normalizedAddressSnapshot.phone,
      address_snapshot: normalizedAddressSnapshot,
      subtotal_paise: calc.subtotal_paise,
      delivery_fee_paise: calc.delivery_fee_paise,
      discount_paise: 0,
      total_paise: calc.total_paise,
      payment_method: 'RAZORPAY',
      payment_status: 'paid',
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      order_status: 'placed',
      is_stock_restored: false,
      cancel_reason: null,
      items: verifiedItemsWithIds,
      order_items: orderItemsSnapshots,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    if (source === 'local') {
      db.orders.unshift(newOrder);
      broadcastEvent('ORDER_CREATED', newOrder);
      broadcastEvent(
        'STOCK_BATCH_UPDATED',
        verifiedItemsWithIds.map((i) => ({ product_id: i.product_id }))
      );
    }
    if (pendingSession) {
      delete sessions[razorpay_order_id];
    }
    saveDB(db);

    return (
      sendJson(res, 201, {
        success: true,
        verified: true,
        source,
        order_id: newOrder.id,
        order_number: newOrder.order_number,
        order: newOrder,
      }),
      true
    );
  }

  // 5. POST /api/razorpay/webhook
  if (pathname === '/api/razorpay/webhook' && method === 'POST') {
    const rawBody = await readRawBody(req);
    const sigHeader = req.headers['x-razorpay-signature'];

    const webhookCheck = verifyWebhookSignature(rawBody, sigHeader);
    if (!webhookCheck.valid) {
      return sendJson(res, 400, { error: webhookCheck.reason || 'Invalid webhook signature' }), true;
    }

    let eventPayload = {};
    try {
      eventPayload = JSON.parse(rawBody || '{}');
    } catch {
      return sendJson(res, 400, { error: 'Invalid webhook JSON' }), true;
    }

    const eventType = eventPayload.event;
    const paymentEntity = eventPayload?.payload?.payment?.entity;

    if (paymentEntity?.order_id) {
      const matchedOrder = db.orders.find((o) => o.razorpay_order_id === paymentEntity.order_id);
      if (matchedOrder) {
        if (eventType === 'payment.captured' && matchedOrder.payment_status !== 'paid') {
          matchedOrder.payment_status = 'paid';
          matchedOrder.razorpay_payment_id = paymentEntity.id || matchedOrder.razorpay_payment_id;
          matchedOrder.updated_at = new Date().toISOString();
          saveDB(db);
          broadcastEvent('ORDER_UPDATED', matchedOrder);
        } else if (eventType === 'payment.failed' && matchedOrder.payment_status === 'pending') {
          matchedOrder.payment_status = 'failed';
          matchedOrder.updated_at = new Date().toISOString();
          saveDB(db);
          broadcastEvent('ORDER_UPDATED', matchedOrder);
        }
      }
    }

    return sendJson(res, 200, { received: true, event: eventType }), true;
  }

  return sendJson(res, 404, { error: `Razorpay route not found: ${method} ${pathname}` }), true;
}
