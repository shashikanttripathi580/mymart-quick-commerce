import crypto from 'crypto';

const SIM_FALLBACK_SECRET = 'mymart_local_razorpay_simulation_secret';

function isPlaceholder(val) {
  if (!val) return true;
  const trimmed = String(val).trim();
  return (
    !trimmed ||
    trimmed.startsWith('your-') ||
    trimmed.includes('xxxxxxxx') ||
    trimmed === 'rzp_test_placeholder'
  );
}

/**
 * Returns non-sensitive Razorpay configuration status for clients & diagnostics.
 * Never exposes RAZORPAY_KEY_SECRET or RAZORPAY_WEBHOOK_SECRET.
 */
export function getRazorpayConfig(env = process.env) {
  const explicitlyDisabled = String(env.RAZORPAY_ENABLED || '').toLowerCase() === 'false';
  if (explicitlyDisabled) {
    return {
      enabled: false,
      configured: false,
      mode: 'disabled',
      key_id: null,
      currency: 'INR',
      webhook_configured: false,
    };
  }

  const keyId = (env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (env.RAZORPAY_WEBHOOK_SECRET || '').trim();

  const liveConfigured = !isPlaceholder(keyId) && !isPlaceholder(keySecret);
  const simulationAllowed = String(env.RAZORPAY_TEST_SIMULATION || 'true').toLowerCase() !== 'false';

  if (liveConfigured) {
    return {
      enabled: true,
      configured: true,
      mode: 'razorpay',
      key_id: keyId,
      currency: 'INR',
      webhook_configured: !isPlaceholder(webhookSecret),
    };
  }

  if (simulationAllowed) {
    return {
      enabled: true,
      configured: false,
      mode: 'simulation',
      key_id: 'rzp_test_simulation_local',
      currency: 'INR',
      webhook_configured: !isPlaceholder(webhookSecret),
    };
  }

  return {
    enabled: false,
    configured: false,
    mode: 'disabled',
    key_id: null,
    currency: 'INR',
    webhook_configured: false,
  };
}

function getActiveSigningSecret(env = process.env) {
  const config = getRazorpayConfig(env);
  if (config.mode === 'razorpay') {
    return (env.RAZORPAY_KEY_SECRET || '').trim();
  }
  if (config.mode === 'simulation') {
    return (env.RAZORPAY_SIM_SECRET || SIM_FALLBACK_SECRET).trim();
  }
  return '';
}

/**
 * Computes & validates order totals on the server using catalog prices and store settings.
 * Never trusts client-submitted amounts.
 */
export function computeOrderTotals(db, items) {
  if (!items || !Array.isArray(items) || items.length === 0) {
    return { ok: false, status: 400, error: 'Order must contain at least 1 item' };
  }

  const settings = db?.store_settings || {};
  if (settings.is_store_open === false) {
    return { ok: false, status: 400, error: 'Store is currently closed. Please check back later.' };
  }

  const products = Array.isArray(db?.products) ? db.products : [];
  let subtotalPaise = 0;
  const verifiedItems = [];

  for (const item of items) {
    const qty = Number(item?.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      return { ok: false, status: 400, error: 'Item quantity must be a positive integer' };
    }

    const product = products.find((p) => p.id === item.product_id);
    if (!product) {
      return { ok: false, status: 400, error: `Product ${item.product_id} no longer exists.` };
    }
    if (product.is_active === false) {
      return { ok: false, status: 400, error: `Product "${product.name}" is currently inactive.` };
    }
    if (product.stock_quantity < qty) {
      return {
        ok: false,
        status: 400,
        error: `Insufficient stock for "${product.name}". Available: ${product.stock_quantity}, requested: ${qty}.`,
      };
    }

    const lineTotalPaise = product.selling_price_paise * qty;
    subtotalPaise += lineTotalPaise;

    verifiedItems.push({
      product_id: product.id,
      product_name: product.name,
      product_image_url: (product.image_urls && product.image_urls[0]) || '',
      unit_label: product.unit_label || '',
      quantity: qty,
      price_paise: product.selling_price_paise,
      subtotal_paise: lineTotalPaise,
    });
  }

  const minOrderPaise = Number(settings.minimum_order_paise ?? 9900);
  if (subtotalPaise < minOrderPaise) {
    return {
      ok: false,
      status: 400,
      error: `Minimum order amount is ₹${(minOrderPaise / 100).toFixed(2)}. Current subtotal is ₹${(subtotalPaise / 100).toFixed(2)}.`,
    };
  }

  const freeThresholdPaise = Number(settings.free_delivery_threshold_paise ?? 24900);
  const standardFeePaise = Number(settings.delivery_fee_paise ?? 2500);
  const deliveryFeePaise = subtotalPaise >= freeThresholdPaise ? 0 : standardFeePaise;
  const totalPaise = subtotalPaise + deliveryFeePaise;

  return {
    ok: true,
    subtotal_paise: subtotalPaise,
    delivery_fee_paise: deliveryFeePaise,
    total_paise: totalPaise,
    verifiedItems,
  };
}

/**
 * Creates a Razorpay Order via Razorpay REST API (or local simulation if keys are not configured).
 */
export async function createRazorpayOrder(
  { amountPaise, currency = 'INR', receipt, notes = {} },
  env = process.env,
  fetchImpl = globalThis.fetch
) {
  const config = getRazorpayConfig(env);
  if (!config.enabled) {
    throw new Error('Razorpay payments are disabled on this server');
  }

  const amount = Math.round(Number(amountPaise));
  if (!Number.isFinite(amount) || amount < 100) {
    throw new Error('Razorpay requires a minimum amount of 100 paise (₹1)');
  }

  if (config.mode === 'simulation') {
    return {
      id: `order_sim_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      entity: 'order',
      amount,
      amount_paid: 0,
      amount_due: amount,
      currency,
      receipt,
      status: 'created',
      attempts: 0,
      notes,
      created_at: Math.floor(Date.now() / 1000),
      simulated: true,
    };
  }

  const keyId = (env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (env.RAZORPAY_KEY_SECRET || '').trim();
  const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const response = await fetchImpl('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount,
      currency,
      receipt,
      notes,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = data?.error?.description || data?.error?.code || `HTTP ${response.status}`;
    throw new Error(`Razorpay order creation failed: ${reason}`);
  }

  return data;
}

/**
 * Verifies Razorpay Checkout payment signature:
 * HMAC-SHA256(key_secret, `${razorpay_order_id}|${razorpay_payment_id}`)
 */
export function verifyPaymentSignature(
  { razorpay_order_id, razorpay_payment_id, razorpay_signature },
  env = process.env
) {
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return { valid: false, reason: 'Missing Razorpay verification fields' };
  }

  const secret = getActiveSigningSecret(env);
  if (!secret) {
    return { valid: false, reason: 'Razorpay signing secret is not configured' };
  }

  const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
  const expectedHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const providedHex = String(razorpay_signature).trim();

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex, 'utf8');

  if (expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: 'Signature length mismatch' };
  }

  const valid = crypto.timingSafeEqual(expectedBuf, providedBuf);
  return valid ? { valid: true } : { valid: false, reason: 'Signature mismatch' };
}

/**
 * Verifies Razorpay Webhook signature (`X-Razorpay-Signature` header) against raw request body.
 */
export function verifyWebhookSignature(rawBody, signatureHeader, env = process.env) {
  const webhookSecret = (env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (isPlaceholder(webhookSecret)) {
    return { valid: false, reason: 'RAZORPAY_WEBHOOK_SECRET is not configured' };
  }
  if (!signatureHeader || typeof rawBody !== 'string') {
    return { valid: false, reason: 'Missing webhook payload or signature header' };
  }

  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const providedHex = String(signatureHeader).trim();

  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  const providedBuf = Buffer.from(providedHex, 'utf8');

  if (expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: 'Webhook signature length mismatch' };
  }

  const valid = crypto.timingSafeEqual(expectedBuf, providedBuf);
  return valid ? { valid: true } : { valid: false, reason: 'Webhook signature mismatch' };
}

/**
 * Generates a valid signed payment response ONLY when running in local simulation mode.
 */
export function createSimulatedPaymentSuccess({ razorpay_order_id }, env = process.env) {
  const config = getRazorpayConfig(env);
  if (config.mode !== 'simulation') {
    throw new Error('Simulation payment endpoint is only available when Razorpay live keys are not set');
  }
  if (!razorpay_order_id) {
    throw new Error('razorpay_order_id is required');
  }

  const razorpay_payment_id = `pay_sim_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const secret = getActiveSigningSecret(env);
  const razorpay_signature = crypto
    .createHmac('sha256', secret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  return {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  };
}
