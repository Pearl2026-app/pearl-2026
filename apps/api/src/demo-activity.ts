import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@sahyadri/db';
import { DEMO_CODE } from './auth/otp.service';

/**
 * Demo site only (D66): a little recent business, so the presentation does not open on empty screens.
 * Everything goes through the API's own endpoints, so the same rules apply as for real use:
 * enquiries, orders at different stages, one paid online through the sandbox, and deliveries waiting for the Pune rider.
 */
export async function fillDemoActivity(base: string, db: PrismaClient): Promise<string> {
  let ip = 10;
  const call = async <T = any>(path: string, opts: { method?: string; body?: unknown; token?: string; cart?: string } = {}): Promise<T> => {
    const r = await fetch(base + path, {
      method: opts.method ?? (opts.body ? 'POST' : 'GET'),
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': `10.99.0.${ip++ % 250}`, // spread over addresses, like real visitors (rate limits are per address)
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.cart ? { 'X-Cart-Token': opts.cart } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${opts.method ?? 'POST'} ${path} → ${r.status} ${JSON.stringify(json)}`);
    return json as T;
  };

  const admin = (await call('/auth/staff/verify', { body: { challengeId: (await call('/auth/staff/login', { body: { email: 'admin@sahyadripearls.test', password: process.env.SEED_PASSWORD ?? 'Sahyadri@2026' } })).challengeId, code: DEMO_CODE } })).accessToken as string;
  const rider = (await call('/auth/partner/otp/verify', { body: { challengeId: (await call('/auth/partner/otp/request', { body: { identifier: '+919800000005' } })).challengeId, code: DEMO_CODE } })).accessToken as string;
  const pune = await db.city.findUniqueOrThrow({ where: { slug: 'pune' } });
  const partner = await db.deliveryPartner.findUniqueOrThrow({ where: { phone: '+919800000005' } });
  // Pieces in stock with a listed price, cheapest first, so cash on delivery is allowed.
  const pieces = await db.product.findMany({ where: { status: 'PUBLISHED', priceOnRequest: false, soldAt: null, pricePaise: { lte: 4_000_000 } }, orderBy: { pricePaise: 'asc' }, take: 12 });

  const buyers = [
    { name: 'Meera Joshi', phone: '9876501101', line1: '4 Law College Road', area: 'Erandwane', pincode: '411004' },
    { name: 'Rohan Kulkarni', phone: '9876501102', line1: '7 Karve Road', area: 'Kothrud', pincode: '411038' },
    { name: 'Sneha Deshpande', phone: '9876501103', line1: '21 Baner Road', area: 'Baner', pincode: '411045' },
    { name: 'Aditya Rao', phone: '9876501104', line1: '9 North Main Road', area: 'Koregaon Park', pincode: '411001' },
    { name: 'Priya Nair', phone: '9876501105', line1: '15 Aundh Road', area: 'Aundh', pincode: '411007' },
    { name: 'Kavya Shah', phone: '9876501106', line1: '3 Senapati Bapat Road', area: 'Shivajinagar', pincode: '411016' },
  ];
  const order = async (i: number, method: 'COD' | 'ONLINE', gift = false) => {
    const b = buyers[i]!;
    const add = await call('/cart/items', { body: { productId: pieces[i]!.id, quantity: 1 } });
    return call('/checkout', {
      cart: add.token,
      body: {
        contact: { name: b.name, phone: b.phone },
        address: { name: b.name, phone: b.phone, line1: b.line1, area: b.area, cityName: 'Pune', state: 'Maharashtra', pincode: b.pincode },
        cityId: pune.id,
        paymentMethod: method,
        ...(gift ? { giftWrap: true, giftMessage: 'Happy anniversary, with love' } : {}),
        source: 'instagram',
        utm: { utm_source: 'instagram' },
      },
    });
  };
  const move = (id: string, status: string, reason?: string) => call(`/admin/orders/${id}/status`, { token: admin, body: { status, ...(reason ? { reason } : {}) } });
  const toAssigned = async (id: string, alreadyConfirmed = false) => {
    if (!alreadyConfirmed) await move(id, 'CONFIRMED'); // a paid online order confirms itself
    await move(id, 'PACKED');
    await call(`/admin/orders/${id}/assign-delivery`, { token: admin, body: { deliveryPartnerId: partner.id } });
  };

  // 1. New today, waiting for head office.
  await order(0, 'COD');
  // 2. Confirmed, gift packed.
  const confirmed = await order(1, 'COD', true);
  await move(confirmed.order.id, 'CONFIRMED');
  // 3–4. With the Pune rider: one to pick up, one already on the road.
  const assigned = await order(2, 'COD');
  await toAssigned(assigned.order.id);
  const onRoad = await order(3, 'COD');
  await toAssigned(onRoad.order.id);
  await call(`/delivery/jobs/${onRoad.order.id}/picked-up`, { token: rider, body: { clientEventId: randomUUID() } });
  await call(`/delivery/jobs/${onRoad.order.id}/out-for-delivery`, { token: rider, body: { clientEventId: randomUUID() } });
  // 5. Paid online through the payment sandbox.
  const online = await order(4, 'ONLINE');
  if (online.payment?.orderId) await call(`/payments/sandbox/${online.payment.orderId}/complete`, { body: { outcome: 'success' } });
  // 6. Paid online and already delivered (handed over at the store): shows in the sales figures.
  const done = await order(5, 'ONLINE');
  if (done.payment?.orderId) await call(`/payments/sandbox/${done.payment.orderId}/complete`, { body: { outcome: 'success' } });
  await toAssigned(done.order.id, true);
  await move(done.order.id, 'PICKED_UP');
  await move(done.order.id, 'OUT_FOR_DELIVERY');
  await move(done.order.id, 'DELIVERED', 'Collected at the Koregaon Park store (demo)');

  // Enquiries from the website and Instagram, as they arrive on WhatsApp.
  const enquiries: Array<Record<string, unknown>> = [
    { type: 'PRODUCT', productId: pieces[6]?.id, citySlug: 'pune', name: 'Anjali Patil', phone: '+919876501107', source: 'website', message: 'Is this available in a longer length?' },
    { type: 'PRODUCT', productId: pieces[7]?.id, citySlug: 'mumbai', name: 'Farhan Sheikh', phone: '+919876501108', source: 'instagram', message: 'Can I see this at your Bandra store?' },
    { type: 'BULK', citySlug: 'pune', name: 'Shree Weddings', phone: '+919876501109', source: 'website', message: 'Return gifts for 40 guests, budget ₹2,000 each.' },
    { type: 'CONTACT', citySlug: 'mumbai', name: 'Neha Iyer', phone: '+919876501110', source: 'google', message: 'Do you restring pearl necklaces?' },
  ];
  for (const e of enquiries) await call('/enquiries', { body: { ...e, clientId: randomUUID() } }).catch(() => undefined);
  const inTwoDays = new Date(Date.now() + 2 * 86400_000 + 5.5 * 3600_000).toISOString().slice(0, 10);
  await call('/enquiries/consultation', { body: { mode: 'VIDEO', date: inTwoDays, slot: 'EVENING', name: 'Ritu Agarwal', phone: '9876501111', citySlug: 'pune', notes: 'Bridal set for a December wedding.' } }).catch(() => undefined);
  return `6 orders and 5 enquiries created`;
}

/**
 * Demo site only: keeps the test delivery partner (Vikram Pawar, +91 98000 00005, code 123456) supplied with
 * deliveries to try in the app. When fewer than 3 are open (assigned, picked up or on the road), new cash-on-delivery
 * orders are placed through the shop and assigned to him, exactly as head office would. Runs after start and every
 * few minutes, so testing never runs out of jobs.
 */
export async function topUpRiderJobs(base: string, db: PrismaClient, keep = 3): Promise<number> {
  const partner = await db.deliveryPartner.findUnique({ where: { phone: '+919800000005' } });
  const pune = await db.city.findUnique({ where: { slug: 'pune' } });
  if (!partner || !pune) return 0;
  const open = await db.delivery.count({ where: { deliveryPartnerId: partner.id, status: { in: ['ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'] } } });
  const need = Math.max(0, keep - open);
  if (!need) return 0;
  let ip = 120;
  const call = async <T = any>(path: string, opts: { body?: unknown; token?: string; cart?: string } = {}): Promise<T> => {
    const r = await fetch(base + path, {
      method: opts.body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': `10.98.0.${ip++ % 250}`,
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.cart ? { 'X-Cart-Token': opts.cart } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${path} → ${r.status} ${JSON.stringify(json)}`);
    return json as T;
  };
  const admin = (await call('/auth/staff/verify', { body: { challengeId: (await call('/auth/staff/login', { body: { email: 'admin@sahyadripearls.test', password: process.env.SEED_PASSWORD ?? 'Sahyadri@2026' } })).challengeId, code: DEMO_CODE } })).accessToken as string;
  const pieces = await db.product.findMany({
    where: { status: 'PUBLISHED', archivedAt: null, priceOnRequest: false, outOfStock: false, quantity: { gt: 2 }, sku: { startsWith: 'SPF-' }, pricePaise: { lte: 1_500_000 } },
    orderBy: { pricePaise: 'asc' },
    take: 30,
    select: { id: true, sizes: true },
  });
  const buyers = [
    { name: 'Ananya Kulkarni', phone: '9876502201', line1: '12 FC Road', area: 'Shivajinagar', pincode: '411005' },
    { name: 'Rahul Bhosale', phone: '9876502202', line1: '5 Paud Road', area: 'Kothrud', pincode: '411038' },
    { name: 'Pooja Jadhav', phone: '9876502203', line1: '18 ITI Road', area: 'Aundh', pincode: '411007' },
    { name: 'Siddharth Mehta', phone: '9876502204', line1: '2 Lane 5, Koregaon Park', area: 'Koregaon Park', pincode: '411001' },
    { name: 'Neha Gokhale', phone: '9876502205', line1: '30 Baner Road', area: 'Baner', pincode: '411045' },
  ];
  let made = 0;
  for (let n = 0; n < need && pieces.length; n++) {
    const k = Math.floor(Math.random() * pieces.length);
    const piece = pieces[k]!;
    const b = buyers[Math.floor(Math.random() * buyers.length)]!;
    const size = Array.isArray(piece.sizes) ? (piece.sizes as Array<{ label: string }>)[0]?.label : undefined;
    const add = await call('/cart/items', { body: { productId: piece.id, quantity: 1, ...(size ? { size } : {}) } });
    const placed = await call('/checkout', {
      cart: add.token,
      body: {
        contact: { name: b.name, phone: b.phone },
        address: { name: b.name, phone: b.phone, line1: b.line1, area: b.area, cityName: 'Pune', state: 'Maharashtra', pincode: b.pincode },
        cityId: pune.id,
        paymentMethod: 'COD',
        source: 'website',
      },
    });
    const id = placed.order.id as string;
    for (const status of ['CONFIRMED', 'PACKED']) await call(`/admin/orders/${id}/status`, { token: admin, body: { status } });
    await call(`/admin/orders/${id}/assign-delivery`, { token: admin, body: { deliveryPartnerId: partner.id } });
    made++;
  }
  return made;
}
