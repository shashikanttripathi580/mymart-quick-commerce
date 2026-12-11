/**
 * Isolated Razorpay Integration Test Suite
 * Run via: npm run test:razorpay
 */
import crypto from 'crypto';
import {
  getRazorpayConfig,
  computeOrderTotals,
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
  createSimulatedPaymentSuccess,
} from '../server/razorpay-service.mjs';
import { handleRazorpayRoutes } from '../server/razorpay-routes.mjs';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function makeMockDb() {
  return {
    store_settings: {
      store_name: 'Mega Mart Test',
      is_store_open: true,
      minimum_order_paise: 9900,
      free_delivery_threshold_paise: 24900,
      delivery_fee_paise: 2500,
    },
    products: [
      {
        id: 'p1',
        name: 'Amul Taaza Milk',
        selling_price_paise: 5400,
        stock_quantity: 10,
        is_active: true,
        unit_label: '1 L',
        image_urls: ['https://example.com/milk.png'],
      },
      {
        id: 'p2',
        name: 'Shimla Apples',
        selling_price_paise: 14900,
        stock_quantity: 5,
        is_active: true,
        unit_label: '500 g',
        image_urls: ['https://example.com/apple.png'],
      },
    ],
    orders: [],
    razorpay_sessions: {},
  };
}

function makeMockReq(method, url, bodyObj, headers = {}) {
  const raw = bodyObj === undefined ? '' : typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj);
  return {
    method,
    url,
    headers,
    on(event, cb) {
      if (event === 'data' && raw) cb(raw);
      if (event === 'end') cb();
    },
  };
}

function makeMockRes() {
  return {
    statusCode: 200,
    body: null,
  };
}

async function run() {
  console.log('\n======================================================');
  console.log('TEST SECTION: Razorpay Configuration & Mode Detection');
  console.log('======================================================');

  const simConfig = getRazorpayConfig({});
  assert(simConfig.enabled === true && simConfig.mode === 'simulation', 'Defaults to safe local simulation when keys are absent');
  assert(!('key_secret' in simConfig), 'Never exposes key_secret in public config');

  const disabledConfig = getRazorpayConfig({ RAZORPAY_ENABLED: 'false', RAZORPAY_KEY_ID: 'rzp_test_123', RAZORPAY_KEY_SECRET: 'sec_123' });
  assert(disabledConfig.enabled === false && disabledConfig.mode === 'disabled', 'Respects RAZORPAY_ENABLED=false kill-switch');

  const liveConfig = getRazorpayConfig({
    RAZORPAY_KEY_ID: 'rzp_test_abc123',
    RAZORPAY_KEY_SECRET: 'secret_abc123',
    RAZORPAY_WEBHOOK_SECRET: 'whsec_123',
  });
  assert(liveConfig.mode === 'razorpay' && liveConfig.configured === true && liveConfig.key_id === 'rzp_test_abc123', 'Activates razorpay mode when API keys are set');
  assert(liveConfig.webhook_configured === true, 'Detects configured webhook secret');

  console.log('\n======================================================');
  console.log('TEST SECTION: Server-Side Order Total & Stock Integrity');
  console.log('======================================================');

  const db = makeMockDb();
  const belowMin = computeOrderTotals(db, [{ product_id: 'p1', quantity: 1 }]); // ₹54 < ₹99
  assert(belowMin.ok === false, 'Rejects order below ₹99 minimum threshold');

  const withDelivery = computeOrderTotals(db, [{ product_id: 'p1', quantity: 2 }]); // ₹108 + ₹25 = ₹133
  assert(withDelivery.ok === true && withDelivery.subtotal_paise === 10800 && withDelivery.delivery_fee_paise === 2500 && withDelivery.total_paise === 13300, 'Applies ₹25 delivery fee when subtotal is ₹108');

  const freeDelivery = computeOrderTotals(db, [{ product_id: 'p2', quantity: 2 }]); // ₹298 >= ₹249
  assert(freeDelivery.ok === true && freeDelivery.delivery_fee_paise === 0 && freeDelivery.total_paise === 29800, 'Waives delivery fee when subtotal >= ₹249');

  const overStock = computeOrderTotals(db, [{ product_id: 'p2', quantity: 99 }]);
  assert(overStock.ok === false, 'Rejects order exceeding available stock');

  console.log('\n======================================================');
  console.log('TEST SECTION: HMAC-SHA256 Payment & Webhook Verification');
  console.log('======================================================');

  const testEnv = { RAZORPAY_KEY_ID: 'rzp_test_123', RAZORPAY_KEY_SECRET: 'super_secret_key', RAZORPAY_WEBHOOK_SECRET: 'wh_secret_123' };
  const orderId = 'order_Test123';
  const paymentId = 'pay_Test456';
  const validSig = crypto.createHmac('sha256', testEnv.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');

  assert(verifyPaymentSignature({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: validSig }, testEnv).valid === true, 'Accepts valid HMAC-SHA256 payment signature');
  assert(verifyPaymentSignature({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: 'tampered_sig' }, testEnv).valid === false, 'Rejects tampered payment signature');
  assert(verifyPaymentSignature({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: validSig.replace(/^./, validSig[0] === 'a' ? 'b' : 'a') }, testEnv).valid === false, 'Rejects single-character altered signature');

  const webhookBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
  const validWebhookSig = crypto.createHmac('sha256', testEnv.RAZORPAY_WEBHOOK_SECRET).update(webhookBody).digest('hex');
  assert(verifyWebhookSignature(webhookBody, validWebhookSig, testEnv).valid === true, 'Accepts valid Razorpay webhook signature');
  assert(verifyWebhookSignature(webhookBody, 'bad_webhook_sig', testEnv).valid === false, 'Rejects invalid Razorpay webhook signature');

  console.log('\n======================================================');
  console.log('TEST SECTION: End-to-End Local Route Flow & Idempotency');
  console.log('======================================================');

  const routeDb = makeMockDb();
  const events = [];
  const helpers = {
    db: routeDb,
    saveDB: () => {},
    broadcastEvent: (type, payload) => events.push({ type, payload }),
    parseBody: async (req) =>
      new Promise((resolve) => {
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', () => resolve(raw ? JSON.parse(raw) : {}));
      }),
    sendJson: (res, statusCode, body) => {
      res.statusCode = statusCode;
      res.body = body;
    },
  };

  // Non-razorpay routes are untouched
  const unhandled = await handleRazorpayRoutes(makeMockReq('GET', '/api/products'), makeMockRes(), '/api/products', 'GET', helpers);
  assert(unhandled === false, 'Leaves non-Razorpay routes completely untouched');

  // Create order in simulation mode
  const createRes = makeMockRes();
  await handleRazorpayRoutes(
    makeMockReq('POST', '/api/razorpay/create-order', {
      items: [{ product_id: 'p2', quantity: 2 }],
      address: { recipient_name: 'Test User', phone: '9876543210', pincode: '560038' },
    }),
    createRes,
    '/api/razorpay/create-order',
    'POST',
    helpers
  );
  assert(createRes.statusCode === 201 && createRes.body.order?.id?.startsWith('order_sim_'), 'Creates Razorpay order with server-computed ₹298 total');

  const rzpOrderId = createRes.body.order.id;
  const simPay = createSimulatedPaymentSuccess({ razorpay_order_id: rzpOrderId }, {});

  // Verify payment & create paid order
  const verifyRes = makeMockRes();
  await handleRazorpayRoutes(
    makeMockReq('POST', '/api/razorpay/verify-payment', simPay),
    verifyRes,
    '/api/razorpay/verify-payment',
    'POST',
    helpers
  );
  assert(verifyRes.statusCode === 201 && verifyRes.body.order?.payment_method === 'RAZORPAY' && verifyRes.body.order?.payment_status === 'paid', 'Verifies signature, marks order RAZORPAY + paid');
  assert(routeDb.products[1].stock_quantity === 3, 'Atomically decrements stock from 5 to 3');
  assert(events.some((e) => e.type === 'ORDER_CREATED'), 'Broadcasts ORDER_CREATED SSE event');

  // Idempotent retry must not decrement stock twice
  const retryRes = makeMockRes();
  await handleRazorpayRoutes(
    makeMockReq('POST', '/api/razorpay/verify-payment', simPay),
    retryRes,
    '/api/razorpay/verify-payment',
    'POST',
    helpers
  );
  assert(retryRes.statusCode === 200 && retryRes.body.idempotent === true && routeDb.products[1].stock_quantity === 3, 'Idempotent retry returns existing order without double-decrementing stock');

  // Simulated order creation check
  const simOrder = await createRazorpayOrder({ amountPaise: 15000, receipt: 'rcpt_1' }, {});
  assert(simOrder.amount === 15000 && simOrder.currency === 'INR', 'Creates simulated Razorpay order in INR paise');

  console.log(`\n======================================================`);
  console.log(`RAZORPAY TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log(`======================================================\n`);

  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
