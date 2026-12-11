import { Order, Product } from '@mymart/shared';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface RazorpayConfigResponse {
  enabled: boolean;
  configured: boolean;
  mode: 'razorpay' | 'simulation' | 'disabled';
  key_id: string | null;
  currency: string;
  webhook_configured: boolean;
}

export interface CreateRazorpayOrderResponse {
  success: boolean;
  mode: 'razorpay' | 'simulation';
  source: 'local' | 'supabase';
  key_id: string;
  store_name: string;
  order: {
    id: string;
    amount: number;
    currency: string;
    receipt: string;
  };
  breakdown: {
    subtotal_paise: number;
    delivery_fee_paise: number;
    total_paise: number;
  };
}

export interface RazorpayPaymentSuccessPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: any) => void) => void;
    };
  }
}

export function getRazorpayApiBase(): string {
  const raw =
    import.meta.env.VITE_RAZORPAY_API_URL ||
    import.meta.env.VITE_LOCAL_API_URL ||
    'http://localhost:5001/api';
  return String(raw).replace(/\/+$/, '');
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
}

export async function fetchRazorpayConfig(): Promise<RazorpayConfigResponse> {
  try {
    const res = await fetch(`${getRazorpayApiBase()}/razorpay/config`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as RazorpayConfigResponse;
  } catch {
    return {
      enabled: false,
      configured: false,
      mode: 'disabled',
      key_id: null,
      currency: 'INR',
      webhook_configured: false,
    };
  }
}

export async function createRazorpayBackendOrder(params: {
  items: { product: Product; quantity: number }[];
  address: Record<string, unknown>;
  userId?: string;
}): Promise<CreateRazorpayOrderResponse> {
  const res = await fetch(`${getRazorpayApiBase()}/razorpay/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: params.items.map((i) => ({
        product_id: i.product.id,
        quantity: i.quantity,
      })),
      address: params.address,
      user_id: params.userId || 'cust-demo',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not initialize Razorpay order');
  }
  return data as CreateRazorpayOrderResponse;
}

export async function simulateRazorpayPayment(
  razorpayOrderId: string
): Promise<RazorpayPaymentSuccessPayload> {
  const res = await fetch(`${getRazorpayApiBase()}/razorpay/simulate-pay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ razorpay_order_id: razorpayOrderId }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Simulated Razorpay payment failed');
  }
  return {
    razorpay_order_id: data.razorpay_order_id,
    razorpay_payment_id: data.razorpay_payment_id,
    razorpay_signature: data.razorpay_signature,
  };
}

export async function verifyAndFinalizeRazorpayOrder(params: {
  payment: RazorpayPaymentSuccessPayload;
  items: { product: Product; quantity: number }[];
  address: Record<string, unknown>;
}): Promise<Order> {
  const res = await fetch(`${getRazorpayApiBase()}/razorpay/verify-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...params.payment,
      items: params.items.map((i) => ({
        product_id: i.product.id,
        quantity: i.quantity,
      })),
      address: params.address,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Razorpay payment verification failed');
  }

  const verifiedOrder = data.order as Order;

  // If items came from Supabase and user isn't in demo mode, best-effort persist to Supabase
  const isDemoMode = localStorage.getItem('mymart_admin_demo') === 'true';
  if (data.source === 'supabase' && isSupabaseConfigured && !isDemoMode) {
    try {
      const { data: insertedOrder, error: orderErr } = await supabase
        .from('orders')
        .insert({
          order_number: verifiedOrder.order_number,
          user_id: 'd0000000-0000-0000-0000-000000000001',
          address_snapshot: params.address,
          subtotal_paise: verifiedOrder.subtotal_paise,
          delivery_fee_paise: verifiedOrder.delivery_fee_paise,
          discount_paise: 0,
          total_paise: verifiedOrder.total_paise,
          order_status: 'placed',
          payment_status: 'paid',
          payment_method: 'RAZORPAY',
          razorpay_order_id: params.payment.razorpay_order_id,
          razorpay_payment_id: params.payment.razorpay_payment_id,
          razorpay_signature: params.payment.razorpay_signature,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (!orderErr && insertedOrder) {
        const orderItems = params.items.map((i) => ({
          order_id: insertedOrder.id,
          product_id: i.product.id,
          product_name_snapshot: i.product.name,
          product_image_snapshot: i.product.image_urls?.[0] || '',
          unit_label_snapshot: i.product.unit_label || '',
          unit_price_paise: i.product.selling_price_paise,
          quantity: i.quantity,
          line_total_paise: i.product.selling_price_paise * i.quantity,
        }));
        await supabase.from('order_items').insert(orderItems);
        return { ...insertedOrder, order_items: orderItems } as Order;
      }
    } catch (err) {
      console.warn('[Razorpay] Supabase insert skipped (run migration 005 if needed):', err);
    }
  }

  return verifiedOrder;
}

export async function openLiveRazorpayModal(params: {
  orderResponse: CreateRazorpayOrderResponse;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  onSuccess: (payload: RazorpayPaymentSuccessPayload) => void;
  onDismiss: () => void;
  onError: (message: string) => void;
}): Promise<void> {
  const loaded = await loadRazorpayCheckoutScript();
  if (!loaded || !window.Razorpay) {
    params.onError('Could not load Razorpay Checkout SDK. Check your internet connection.');
    return;
  }

  const rzp = new window.Razorpay({
    key: params.orderResponse.key_id,
    amount: params.orderResponse.order.amount,
    currency: params.orderResponse.order.currency || 'INR',
    name: params.orderResponse.store_name || 'Mega Mart',
    description: 'Grocery Order Payment',
    order_id: params.orderResponse.order.id,
    prefill: {
      name: params.customerName,
      contact: params.customerPhone,
      email: params.customerEmail || '',
    },
    theme: {
      color: '#059669',
    },
    handler: (response: RazorpayPaymentSuccessPayload) => {
      params.onSuccess(response);
    },
    modal: {
      ondismiss: () => {
        params.onDismiss();
      },
    },
  });

  rzp.on('payment.failed', (response: any) => {
    params.onError(response?.error?.description || 'Payment failed in Razorpay Checkout');
  });

  rzp.open();
}
