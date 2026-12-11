# Razorpay Integration Module (Isolated)

All Razorpay backend logic, database migration, edge worker, and tests live inside this `razorpay/` folder (plus isolated UI components in `apps/admin-dashboard/src/razorpay/` and `apps/customer-app/src/razorpay/`), so COD and manual UPI continue working untouched and Razorpay can be enabled, configured, or disabled without touching the rest of the app.

## Folder Layout

```
razorpay/
├── server/
│   ├── env-loader.mjs          # Zero-dependency .env loader
│   ├── razorpay-service.mjs    # Razorpay Orders API + HMAC-SHA256 verification + local simulation
│   └── razorpay-routes.mjs     # HTTP endpoints mounted at /api/razorpay/*
├── cloudflare-worker/
│   └── razorpay-worker.ts      # Production edge worker for static/Supabase deployments
├── supabase/
│   └── 005_razorpay_payments.sql # Adds RAZORPAY method, columns, unique indexes, and atomic RPC
├── test/
│   └── razorpay-tests.mjs      # Dedicated Razorpay unit & route tests (`npm run test:razorpay`)
└── README.md
```

## How Modes Work

1. **Local Test Simulation Mode (Default if keys are not set in `.env`)**
   - Works out-of-the-box with `npm start` and zero external accounts.
   - Uses real server-side stock checks, total calculation, and HMAC-SHA256 verification against a local simulation secret, so you can test the full checkout -> payment -> admin order flow immediately.
2. **Razorpay Test / Live Mode (When `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` are set in `.env`)**
   - Automatically switches to the real `https://api.razorpay.com/v1/orders` API and opens the official Razorpay Checkout (`https://checkout.razorpay.com/v1/checkout.js`).
3. **Kill Switch (`RAZORPAY_ENABLED=false`)**
   - Immediately disables Razorpay in `.env` while keeping COD and UPI running normally.

## Required Setup For Real Razorpay Payments

### 1. Get Keys from Razorpay Dashboard
- Sign in to [Razorpay Dashboard](https://dashboard.razorpay.com/) (switch to **Test Mode** first, then **Live Mode** after KYC).
- Go to **Account & Settings -> API Keys** and generate a Key ID (`rzp_test_...` or `rzp_live_...`) and Key Secret.

### 2. Add Environment Variables to Root `.env`
```env
RAZORPAY_ENABLED=true
RAZORPAY_KEY_ID=rzp_test_your_key_id
RAZORPAY_KEY_SECRET=your_key_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```
- **Never** expose `RAZORPAY_KEY_SECRET` or `RAZORPAY_WEBHOOK_SECRET` with `VITE_` or `EXPO_PUBLIC_` prefixes.

### 3. If Using Supabase Production Database
- Run `razorpay/supabase/005_razorpay_payments.sql` in **Supabase Dashboard -> SQL Editor**.
- Deploy `razorpay/cloudflare-worker/razorpay-worker.ts` (or host the Node server) and set `VITE_RAZORPAY_API_URL` / `EXPO_PUBLIC_RAZORPAY_API_URL` to that backend URL.

### 4. Configure Razorpay Webhook (Recommended for Production)
- In Razorpay Dashboard -> **Webhooks -> Add New Webhook**:
  - URL: `https://<your-backend-domain>/api/razorpay/webhook`
  - Secret: same value as `RAZORPAY_WEBHOOK_SECRET`
  - Events: `payment.captured`, `payment.failed`
