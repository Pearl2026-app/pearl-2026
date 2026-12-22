'use client';
import { api } from './api';

type RzpCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: unknown) => void) => void };

/** Loads Razorpay Checkout once. */
export function loadRazorpay(): Promise<void> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { Razorpay?: RzpCtor };
    if (w.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment window.'));
    document.body.appendChild(s);
  });
}

export interface RazorpayCheckout {
  key: string;
  orderId: string;
  amount: number;
  prefill?: Record<string, string | undefined>;
  orderNumber?: string;
}

/**
 * Opens the payment window for a gateway order. On success the payment is verified and confirmed server-side
 * before `done('paid')`; a closed window reports 'cancelled' (the order stays payable).
 */
export async function payWithRazorpay(c: RazorpayCheckout, done: (status: 'paid' | 'cancelled') => void) {
  await loadRazorpay();
  const R = (window as unknown as { Razorpay: RzpCtor }).Razorpay;
  const rzp = new R({
    key: c.key,
    order_id: c.orderId,
    amount: c.amount,
    currency: 'INR',
    name: 'Sahyadri Pearls',
    description: c.orderNumber ? `Order ${c.orderNumber}` : 'Sahyadri Pearls order',
    prefill: c.prefill,
    theme: { color: '#082b34' },
    handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
      await api('/payments/verify', { method: 'POST', json: { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature } }).catch(() => undefined);
      done('paid');
    },
    modal: { ondismiss: () => done('cancelled') },
  });
  rzp.open();
}
