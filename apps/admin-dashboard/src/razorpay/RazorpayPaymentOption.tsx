import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, ShieldCheck, Loader2, X, CheckCircle2, Smartphone } from 'lucide-react';
import { formatPaiseToRupees, Order, PaymentMethod, Product } from '@mymart/shared';
import {
  fetchRazorpayConfig,
  createRazorpayBackendOrder,
  simulateRazorpayPayment,
  verifyAndFinalizeRazorpayOrder,
  openLiveRazorpayModal,
  CreateRazorpayOrderResponse,
} from './razorpay-client';

interface RazorpayPaymentOptionProps {
  selectedMethod: PaymentMethod;
  onSelectMethod: (method: PaymentMethod) => void;
}

export const RazorpayMethodSelector: React.FC<RazorpayPaymentOptionProps> = ({
  selectedMethod,
  onSelectMethod,
}) => {
  const { data: config } = useQuery({
    queryKey: ['razorpay-config'],
    queryFn: fetchRazorpayConfig,
    staleTime: 60_000,
    retry: false,
  });

  if (config && !config.enabled) {
    return null;
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-3 shadow-xs space-y-2">
      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
        Payment Method
      </div>

      {/* Cash on Delivery (Existing Default) */}
      <button
        type="button"
        onClick={() => onSelectMethod('COD')}
        className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition ${
          selectedMethod === 'COD'
            ? 'border-emerald-600 bg-emerald-50/70'
            : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
              selectedMethod === 'COD' ? 'border-emerald-600' : 'border-slate-300'
            }`}
          >
            {selectedMethod === 'COD' && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
          </span>
          <div>
            <div className="text-xs font-bold text-slate-800">Cash on Delivery (COD)</div>
            <div className="text-[10px] text-slate-500">Pay cash or UPI at your doorstep</div>
          </div>
        </div>
        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
          COD
        </span>
      </button>

      {/* Razorpay Online Payment */}
      <button
        type="button"
        onClick={() => onSelectMethod('RAZORPAY')}
        className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition ${
          selectedMethod === 'RAZORPAY'
            ? 'border-indigo-600 bg-indigo-50/70'
            : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span
            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
              selectedMethod === 'RAZORPAY' ? 'border-indigo-600' : 'border-slate-300'
            }`}
          >
            {selectedMethod === 'RAZORPAY' && (
              <span className="w-2 h-2 rounded-full bg-indigo-600" />
            )}
          </span>
          <div>
            <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              Pay Online (Razorpay)
              {config?.mode === 'simulation' && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                  TEST SIM
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-500">UPI, Cards, NetBanking &amp; Wallets</div>
          </div>
        </div>
        <span className="text-[10px] font-black px-2 py-0.5 rounded bg-indigo-100 text-indigo-700 flex items-center gap-1">
          <CreditCard className="w-3 h-3" /> PAY
        </span>
      </button>
    </div>
  );
};

interface RazorpayPayButtonProps {
  items: { product: Product; quantity: number }[];
  address: {
    recipient_name: string;
    phone: string;
    [key: string]: unknown;
  };
  totalPaise: number;
  onOrderSuccess: (order: Order) => void;
  onError: (msg: string) => void;
}

export const RazorpayPayButton: React.FC<RazorpayPayButtonProps> = ({
  items,
  address,
  totalPaise,
  onOrderSuccess,
  onError,
}) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [simModalOrder, setSimModalOrder] = useState<CreateRazorpayOrderResponse | null>(null);

  const handleStartPayment = async () => {
    setIsProcessing(true);
    onError('');

    try {
      const orderResp = await createRazorpayBackendOrder({ items, address });

      if (orderResp.mode === 'simulation') {
        setSimModalOrder(orderResp);
        setIsProcessing(false);
        return;
      }

      await openLiveRazorpayModal({
        orderResponse: orderResp,
        customerName: address.recipient_name,
        customerPhone: address.phone,
        onSuccess: async (paymentPayload) => {
          try {
            const finalized = await verifyAndFinalizeRazorpayOrder({
              payment: paymentPayload,
              items,
              address,
            });
            onOrderSuccess(finalized);
          } catch (err: any) {
            onError(err?.message || 'Payment verification failed');
          } finally {
            setIsProcessing(false);
          }
        },
        onDismiss: () => {
          setIsProcessing(false);
        },
        onError: (msg) => {
          setIsProcessing(false);
          onError(msg);
        },
      });
    } catch (err: any) {
      setIsProcessing(false);
      onError(err?.message || 'Failed to start Razorpay checkout');
    }
  };

  const handleConfirmSimulation = async () => {
    if (!simModalOrder) return;
    setIsProcessing(true);
    try {
      const simPayload = await simulateRazorpayPayment(simModalOrder.order.id);
      const finalized = await verifyAndFinalizeRazorpayOrder({
        payment: simPayload,
        items,
        address,
      });
      setSimModalOrder(null);
      onOrderSuccess(finalized);
    } catch (err: any) {
      onError(err?.message || 'Simulated payment verification failed');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleStartPayment}
        disabled={isProcessing}
        className="w-full bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] text-white py-3 rounded-xl font-black text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50"
      >
        {isProcessing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Connecting to Razorpay...</span>
          </>
        ) : (
          <>
            <CreditCard className="w-4 h-4" />
            <span>Pay {formatPaiseToRupees(totalPaise)} with Razorpay</span>
          </>
        )}
      </button>

      <p className="text-[10px] text-center text-slate-400 mt-1.5 flex items-center justify-center gap-1">
        <ShieldCheck className="w-3 h-3 text-indigo-600" />
        Secured by Razorpay &bull; HMAC-SHA256 Verified
      </p>

      {/* Local Simulation Modal (only shown when RAZORPAY_KEY_ID is not yet configured) */}
      {simModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border border-slate-200">
            <div className="bg-indigo-700 text-white p-4 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-200">
                  Razorpay Local Test Simulator
                </div>
                <div className="text-sm font-black">{simModalOrder.store_name}</div>
                <div className="text-lg font-black mt-0.5">
                  {formatPaiseToRupees(simModalOrder.order.amount)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSimModalOrder(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="bg-amber-50 border border-amber-200 text-amber-800 p-2.5 rounded-xl text-[11px] leading-relaxed">
                <strong>Local Test Mode:</strong> Add <code>RAZORPAY_KEY_ID</code> and{' '}
                <code>RAZORPAY_KEY_SECRET</code> in <code>.env</code> to launch live Razorpay
                Checkout. This simulator runs the full HMAC-SHA256 backend verification pipeline.
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Razorpay Order ID</span>
                  <span className="font-mono font-bold text-slate-800">
                    {simModalOrder.order.id}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Customer</span>
                  <span className="font-semibold text-slate-800">{address.recipient_name}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <Smartphone className="w-4 h-4 text-indigo-600 shrink-0" />
                <span>Simulates UPI / Card authorization &amp; server signature check</span>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSimModalOrder(null)}
                  disabled={isProcessing}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSimulation}
                  disabled={isProcessing}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  {isProcessing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>Simulate Paid</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
