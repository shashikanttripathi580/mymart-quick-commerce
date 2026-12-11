import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { PaymentMethod, formatPaiseToRupees } from '@mymart/shared';

interface RazorpayOptionCardProps {
  selected: boolean;
  onSelect: () => void;
}

export function isMobileRazorpayConfigured(): boolean {
  const raw = (
    process.env.EXPO_PUBLIC_RAZORPAY_API_URL ||
    process.env.EXPO_PUBLIC_LOCAL_API_URL ||
    ''
  ).trim();
  return Boolean(raw);
}

/**
 * Isolated Razorpay payment method card for React Native CheckoutScreen.
 * Visible on mobile checkout; clearly informs the user if EXPO_PUBLIC_RAZORPAY_API_URL
 * is not configured yet instead of failing silently.
 */
export const RazorpayOptionCard: React.FC<RazorpayOptionCardProps> = ({
  selected,
  onSelect,
}) => {
  const configured = isMobileRazorpayConfigured();

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onSelect}
      style={[
        styles.paymentOption,
        selected ? styles.paymentOptionActive : styles.paymentOptionInactive,
      ]}
    >
      <View style={[styles.radioOuter, !selected && { borderColor: '#cbd5e1' }]}>
        {selected && <View style={styles.radioInner} />}
      </View>
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={styles.paymentName}>Pay Online (Razorpay)</Text>
        <Text style={styles.paymentSub}>
          {configured
            ? 'UPI, Debit/Credit Cards, NetBanking & Wallets'
            : 'UPI, Cards, NetBanking (Backend URL setup needed)'}
        </Text>
      </View>
      <Text style={styles.rzpBadge}>RAZORPAY</Text>
    </TouchableOpacity>
  );
};

interface RazorpayInfoBoxProps {
  totalPayablePaise: number;
}

export const RazorpayInfoBox: React.FC<RazorpayInfoBoxProps> = ({ totalPayablePaise }) => {
  const configured = isMobileRazorpayConfigured();

  return (
    <View style={styles.infoBox}>
      <Text style={styles.infoTitle}>
        Instant Online Payment: {formatPaiseToRupees(totalPayablePaise)}
      </Text>
      <Text style={styles.infoText}>
        {configured
          ? 'Tap "Pay with Razorpay" below to authorize securely via Razorpay Checkout. Your order is confirmed immediately after server-side signature verification.'
          : 'Razorpay backend URL (EXPO_PUBLIC_RAZORPAY_API_URL) is not configured for mobile yet. Deploy razorpay-worker.ts and set the URL in .env, or select COD / Pay Now via UPI above.'}
      </Text>
    </View>
  );
};

export function getRazorpayMobileApiBase(): string {
  const raw =
    process.env.EXPO_PUBLIC_RAZORPAY_API_URL ||
    process.env.EXPO_PUBLIC_LOCAL_API_URL ||
    'http://localhost:5001/api';
  return String(raw).replace(/\/+$/, '');
}

export async function executeMobileRazorpayCheckout(params: {
  items: { product_id: string; quantity: number }[];
  address: Record<string, unknown>;
  userId?: string;
}): Promise<{
  order_id: string;
  order_number: string;
  payment_method: PaymentMethod;
}> {
  if (!isMobileRazorpayConfigured()) {
    throw new Error(
      'Razorpay backend URL (EXPO_PUBLIC_RAZORPAY_API_URL) is not configured for mobile yet. Please use COD or Pay Now via UPI, or deploy razorpay-worker.ts first.'
    );
  }

  const base = getRazorpayMobileApiBase();

  const createRes = await fetch(`${base}/razorpay/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: params.items,
      address: params.address,
      user_id: params.userId || 'cust-mobile',
    }),
  });

  const createData = await createRes.json().catch(() => ({}));
  if (!createRes.ok) {
    throw new Error(createData.error || 'Could not initialize Razorpay order');
  }

  let verificationPayload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  };

  if (createData.mode === 'simulation') {
    const simRes = await fetch(`${base}/razorpay/simulate-pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ razorpay_order_id: createData.order.id }),
    });
    const simData = await simRes.json().catch(() => ({}));
    if (!simRes.ok) {
      throw new Error(simData.error || 'Simulated Razorpay payment failed');
    }
    verificationPayload = {
      razorpay_order_id: simData.razorpay_order_id,
      razorpay_payment_id: simData.razorpay_payment_id,
      razorpay_signature: simData.razorpay_signature,
    };
  } else {
    throw new Error(
      'Native Razorpay Checkout requires react-native-razorpay or a hosted Razorpay payment link on mobile. Please use Web Storefront or COD/UPI.'
    );
  }

  const verifyRes = await fetch(`${base}/razorpay/verify-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...verificationPayload,
      items: params.items,
      address: params.address,
      user_id: params.userId || 'cust-mobile',
    }),
  });

  const verifyData = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok) {
    throw new Error(verifyData.error || 'Razorpay verification failed');
  }

  return {
    order_id: verifyData.order_id,
    order_number: verifyData.order_number,
    payment_method: 'RAZORPAY',
  };
}

const styles = StyleSheet.create({
  paymentOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 14,
    marginTop: 10,
  },
  paymentOptionActive: {
    borderWidth: 1.5,
    borderColor: '#4f46e5',
    backgroundColor: '#eef2ff',
  },
  paymentOptionInactive: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#4f46e5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4f46e5',
  },
  paymentName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  paymentSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  rzpBadge: {
    backgroundColor: '#e0e7ff',
    color: '#4338ca',
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  infoBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#c7d2fe',
  },
  infoTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#312e81',
    marginBottom: 4,
  },
  infoText: {
    fontSize: 11,
    color: '#4338ca',
    lineHeight: 16,
  },
});
