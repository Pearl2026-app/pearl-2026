import { describe, expect, it } from 'vitest';
import { hmacHex, InvalidSignatureError, RazorpayProvider } from '../src/providers/payment';

/** Razorpay provider in test mode, against a stand-in for Razorpay's REST API (no network, no database). */
describe('Razorpay provider', () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const fake = (state: { status: string }) =>
    (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? 'GET', body: init?.body as string | undefined });
      if (url.endsWith('/v1/orders')) return new Response(JSON.stringify({ id: 'order_T1' }), { status: 200 });
      if (url.endsWith('/capture')) {
        state.status = 'captured';
        return new Response(JSON.stringify({ id: 'pay_T1', order_id: 'order_T1', status: 'captured', amount: 534000 }), { status: 200 });
      }
      if (url.includes('/v1/payments/pay_T1')) return new Response(JSON.stringify({ id: 'pay_T1', order_id: 'order_T1', status: state.status, amount: 534000 }), { status: 200 });
      return new Response('not found', { status: 404 });
    }) as unknown as typeof fetch;

  it('creates the gateway order server-side with the amount in paise; the secret stays on the server', async () => {
    const p = new RazorpayProvider('rzp_test_abc', 'secret_xyz', 'whsec', fake({ status: 'created' }));
    expect(p.isLive).toBe(false);
    const o = await p.createOrder({ orderId: 'o1', orderNumber: 'SP-1', amountPaise: 534000, customer: { name: 'A', phone: '9999999999', email: null } });
    expect(o.providerOrderId).toBe('order_T1');
    expect(JSON.stringify(o.checkout)).not.toContain('secret_xyz');
    expect(JSON.parse(calls.at(-1)!.body!)).toMatchObject({ amount: 534000, currency: 'INR', receipt: 'SP-1' });
  });

  it('accepts only a correct checkout signature', () => {
    const p = new RazorpayProvider('rzp_test_abc', 'secret_xyz', 'whsec', fake({ status: 'captured' }));
    const good = hmacHex('secret_xyz', 'order_T1|pay_T1');
    expect(p.verifyClientSignature('order_T1', 'pay_T1', good)).toBe(true);
    expect(p.verifyClientSignature('order_T1', 'pay_T2', good)).toBe(false);
    expect(p.verifyClientSignature('order_T1', 'pay_T1', 'deadbeef')).toBe(false);
  });

  it('confirms a payment on the gateway, capturing an authorised one for its exact amount', async () => {
    const state = { status: 'authorized' };
    const p = new RazorpayProvider('rzp_test_abc', 'secret_xyz', 'whsec', fake(state));
    const r = await p.confirmPayment('pay_T1');
    expect(r).toMatchObject({ providerOrderId: 'order_T1', status: 'captured', amountPaise: 534000 });
    const cap = calls.find((c) => c.url.endsWith('/capture'))!;
    expect(JSON.parse(cap.body!)).toEqual({ amount: 534000, currency: 'INR' });
  });

  it('reports a failed payment as failed (never captured)', async () => {
    const p = new RazorpayProvider('rzp_test_abc', 'secret_xyz', 'whsec', fake({ status: 'failed' }));
    expect((await p.confirmPayment('pay_T1')).status).toBe('failed');
  });

  it('refuses every webhook when no webhook secret is configured', () => {
    const p = new RazorpayProvider('rzp_test_abc', 'secret_xyz', '', fake({ status: 'captured' }));
    const body = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_T1', order_id: 'order_T1', amount: 1 } } } }));
    expect(() => p.parseWebhook(body, { 'x-razorpay-signature': hmacHex('', body) })).toThrow(InvalidSignatureError);
  });

  it('verifies a correctly signed webhook', () => {
    const p = new RazorpayProvider('rzp_test_abc', 'secret_xyz', 'whsec', fake({ status: 'captured' }));
    const body = Buffer.from(JSON.stringify({ id: 'evt1', event: 'payment.captured', payload: { payment: { entity: { id: 'pay_T1', order_id: 'order_T1', amount: 534000 } } } }));
    const e = p.parseWebhook(body, { 'x-razorpay-signature': hmacHex('whsec', body) });
    expect(e).toMatchObject({ type: 'payment.captured', providerOrderId: 'order_T1', providerPaymentId: 'pay_T1', amountPaise: 534000 });
  });
});
