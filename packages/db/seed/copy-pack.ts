// Brings the live shop in line with the client's website copy pack (Sahyadri Pearls, "Pearl farming & website copy",
// Dec 2026) and the corrected stock photos. Runs on every seed (demo and production) and is safe to repeat:
//   - a content block or page is replaced only while it still holds the text the seed first wrote, so anything the
//     owner has since edited in the admin is left alone;
//   - a stock piece's photo is corrected, or the piece hidden, only while it is exactly as the first import left it.
import type { Prisma, PrismaClient } from '@prisma/client';

// Key order is not kept by the database (jsonb), so compare with sorted keys.
const canon = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(canon)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])]))
      : v;
const same = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

/** The client's company details (Sahyadri Pearls Information Sheet, 24 Dec 2026). */
export const COMPANY = {
  legalName: 'Sahyadri Pearl Farming',
  address: 'Survey No. 106/11, Village Latawan, Mandangad, Ratnagiri, Maharashtra 415202',
  gstin: '27EFIPS4923B1ZD',
  phone: '+918468903994',
  phoneDisplay: '+91 84689 03994',
  email: 'admin@sahyadripearls.com',
  whatsapp: '+918485088830',
  whatsappDisplay: '+91 84850 88830',
};

/** [key, what the seed first wrote, what the copy pack says]. */
const BLOCKS: Array<[string, unknown, unknown]> = [
  [
    'home.trust',
    {
      items: [
        { icon: 'farm', title: 'Farm-traced', text: 'Every piece names the farm its pearls came from.' },
        { icon: 'certificate', title: 'Certified', text: 'A certificate of authenticity with a QR code you can verify.' },
        { icon: 'truck', title: 'Insured delivery', text: 'Insured, tracked delivery across India.' },
        { icon: 'chat', title: 'Talk to us', text: 'Questions? Our team answers on WhatsApp.' },
      ],
    },
    {
      // Copy pack 05, "Short trust strip": only points the cultivation SOP supports (no blanket GIA claim).
      items: [
        { icon: 'farm', title: 'Grown by pearl farmers', text: 'We cultivate the pearls behind our collections.' },
        { icon: 'clock', title: '2+ years in the making', text: 'Each pearl develops over a 2+ year cultivation cycle.' },
        { icon: 'certificate', title: 'Mother-of-Pearl nucleus', text: 'Our cultivation method, under our SOPs.' },
        { icon: 'truck', title: 'Insured delivery', text: 'Insured, tracked delivery across India.' },
      ],
    },
  ],
  [
    'product.trust',
    {
      items: [
        { icon: 'farm', title: 'Origin', text: 'Traced to its farm' },
        { icon: 'certificate', title: 'Certified', text: 'QR-verifiable certificate' },
        { icon: 'truck', title: 'Delivery', text: 'Insured, 3–5 working days' },
      ],
    },
    {
      items: [
        { icon: 'farm', title: 'Origin', text: 'Cultivated by Sahyadri pearl farmers' },
        { icon: 'clock', title: 'Grown with patience', text: '2+ year cultivation cycle' },
        { icon: 'truck', title: 'Delivery', text: 'Insured, 3–5 working days' },
      ],
    },
  ],
  [
    'footer.about',
    {
      body: 'Sahyadri Pearls brings farm-traced pearls from Maharashtra to your jewellery box.',
      address: 'Prabhat Road, Erandwane, Pune 411004, Maharashtra',
    },
    {
      body: 'We are pearl farmers. We cultivate genuine pearls within living mussels, each developing over 2+ years, and bring them into our jewellery.',
      address: 'Prabhat Road, Erandwane, Pune 411004, Maharashtra',
    },
  ],
  [
    'home.story',
    {
      body: 'Every Sahyadri pearl is grown on a farm we can name, by people we know. We follow each pearl from the water to your hands.',
      linkLabel: 'Visit our farms',
      linkUrl: '/our-farm',
      imageUrl: '/media/samples/farm-mulshi.svg',
    },
    {
      body: 'We are pearl farmers. At Sahyadri Pearls, we cultivate genuine pearls within living mussels through our own farming process, with each pearl developing over 2+ years. From careful cultivation and harvest to pearl selection and jewellery design, we bring the story behind the pearl into every piece.',
      linkLabel: 'Discover how we farm pearls',
      linkUrl: '/our-farm',
      imageUrl: '/media/samples/farm-mulshi.svg',
    },
  ],
  // The client's real address and contact details (Information Sheet, 24 Dec), in place of the Pune placeholders.
  [
    'footer.about',
    {
      body: 'We are pearl farmers. We cultivate genuine pearls within living mussels, each developing over 2+ years, and bring them into our jewellery.',
      address: 'Prabhat Road, Erandwane, Pune 411004, Maharashtra',
    },
    {
      body: 'We are pearl farmers. We cultivate genuine pearls within living mussels, each developing over 2+ years, and bring them into our jewellery.',
      address: COMPANY.address,
    },
  ],
  [
    'contact.info',
    {
      phone: '+91 98000 00000',
      email: 'care@sahyadripearls.test',
      address: 'Prabhat Road, Erandwane, Pune 411004, Maharashtra',
      hours: 'Mon–Sat, 10 am – 7 pm',
      mapEmbedUrl: 'https://www.google.com/maps?q=Prabhat+Road+Pune&output=embed',
    },
    {
      phone: COMPANY.phoneDisplay,
      email: COMPANY.email,
      whatsapp: COMPANY.whatsappDisplay,
      address: `${COMPANY.legalName}, ${COMPANY.address}`,
      mapEmbedUrl: 'https://www.google.com/maps?q=Latawan,+Mandangad,+Ratnagiri,+Maharashtra+415202&output=embed',
    },
  ],
];


const ABOUT = `## About Sahyadri Pearls

### Our story

**We are the farmers behind the pearls.**

At Sahyadri Pearls, our story begins on the farm. We are pearl farmers as well as creators of pearl jewellery. The pearls featured in our collections are cultivated by us within living mussels through a carefully managed farming process. We do not simply source finished pearls; we are connected to the journey that helps create them.

Our cultivation process uses selected mussels and a Mother-of-Pearl (MOP) nucleus as part of our approved method. Over a development cycle of 2+ years, the mussel gradually deposits layers of nacre around the nucleus, allowing a genuine pearl to develop. Throughout this journey, our team follows cultivation SOPs and gives attention to mussel care, farm management and monitoring.

After harvest, each pearl is cleaned, assessed and selected for its individual character, including its shape, lustre, surface and size. The selected pearls then become part of jewellery designs created to bring out their natural beauty. From pearl farming to the finished piece, Sahyadri Pearls brings together cultivation, experience and craftsmanship.

> **Our belief.** A pearl's story begins long before it is set in jewellery. We believe customers should know not only how a piece looks, but also where its pearl begins and the care that goes into cultivating it.

### Why Sahyadri Pearls

- **Pearl farmers:** we are directly involved in cultivating the pearls behind our collections.
- **A patient process:** our cultivation cycle takes 2+ years, subject to the batch and cultivation conditions.
- **A defined method:** selected mussels, a Mother-of-Pearl nucleus and documented cultivation SOPs guide our work.
- **Pearl-led selection:** harvested pearls are assessed before being chosen for jewellery.
- **Origin with transparency:** we aim to share accurate pearl, process and product details with every customer.

[Discover how we farm pearls](/our-farm) · [Explore the collection](/collections/signature)

### Our franchise partners

- **Ojasni Pearls**, Malvan, Ratnagiri
- **Pearlvista Pearls**, Varanasi and Delhi
- **Swamiraj Pearls**, Pune
- **Raindrop Pearls**, Pune
- **Shree Pearls**, Virar, Mumbai
- **Nyra Pearls**, Pune

### Company details

**${COMPANY.legalName}**

**Registered office:** ${COMPANY.address}

**GSTIN:** ${COMPANY.gstin}

**Customer care:** ${COMPANY.phoneDisplay} · [${COMPANY.email}](mailto:${COMPANY.email})

**WhatsApp:** ${COMPANY.whatsappDisplay}`;

/** The about page as the copy pack first had it (Pune placeholder address), so it can be moved on to the real one. */
const ABOUT_V1 = ABOUT.slice(0, ABOUT.indexOf('### Our franchise partners')) + '**Address:** Prabhat Road, Erandwane, Pune 411004, Maharashtra';

/** [slug, what the seed first wrote, what the copy pack says]. */
const PAGES: Array<[string, string, string]> = [
  [
    'about',
    '## About Sahyadri Pearls\n\nWe are a Pune-based pearl jewellery house selling through our own team, partner vendors and city franchises.\n\n**Address:** Prabhat Road, Erandwane, Pune 411004, Maharashtra',
    ABOUT,
  ],
  [
    'our-story',
    '## Our Story\n\nSahyadri Pearls began on the banks of the Mulshi reservoir, with a simple idea: every pearl should have a birthplace you can name.\n\nToday we work with farms in the Sahyadri hills and on the Konkan coast. We grade every pearl by hand, set it with local craftspeople, and send it to you with a certificate that traces it back to the water it grew in.',
    ABOUT.replace('## About Sahyadri Pearls', '## Our Story'),
  ],
  // The pages as the first copy-pack update left them, with the Pune placeholder address.
  ['about', ABOUT_V1, ABOUT],
  ['our-story', ABOUT_V1.replace('## About Sahyadri Pearls', '## Our Story'), ABOUT.replace('## About Sahyadri Pearls', '## Our Story')],
];

export async function refreshCopyPack(prisma: PrismaClient): Promise<void> {
  let n = 0;
  for (const [key, before, after] of BLOCKS) {
    const b = await prisma.contentBlock.findUnique({ where: { key } });
    if (b && same(b.data, before)) {
      await prisma.contentBlock.update({ where: { key }, data: { data: after as Prisma.InputJsonValue } });
      n++;
    }
  }
  for (const [slug, before, after] of PAGES) {
    const page = await prisma.page.findUnique({ where: { slug }, include: { currentVersion: true } });
    if (!page?.currentVersion || page.currentVersion.body !== before) continue;
    const last = await prisma.pageVersion.findFirst({ where: { pageId: page.id }, orderBy: { version: 'desc' } });
    const v = await prisma.pageVersion.create({ data: { pageId: page.id, version: (last?.version ?? 0) + 1, body: after } });
    await prisma.page.update({ where: { id: page.id }, data: { currentVersionId: v.id } });
    n++;
  }
  if (n) console.log(`Copy pack: ${n} block(s)/page(s) updated.`);
  await refreshCompany(prisma);
  await refreshFarms(prisma);
}

/**
 * Client, 25 Dec 2026: every product to a stock of 10 (counted stock, not one-of-a-kind), sold pieces back on sale,
 * each ring size to 10. Runs once (marked in settings), so later sales and stock edits are never reset on a restart.
 */
export async function restockAll(prisma: PrismaClient) {
  const KEY = 'repair.restock10.20261225';
  if (await prisma.setting.findUnique({ where: { key: KEY } })) return;
  const rows = await prisma.product.findMany({ where: { archivedAt: null }, select: { id: true, sizes: true } });
  const QTY = 10;
  for (let i = 0; i < rows.length; i += 50) {
    await prisma.$transaction(
      rows.slice(i, i + 50).map((r) => {
        const sizes = Array.isArray(r.sizes)
          ? (r.sizes as Array<{ label: string; quantity?: number }>).map((z) => ({ ...z, quantity: QTY }))
          : null;
        return prisma.product.update({
          where: { id: r.id },
          data: {
            stockType: 'QUANTITY',
            quantity: sizes?.length ? QTY * sizes.length : QTY,
            ...(sizes ? { sizes: sizes as Prisma.InputJsonValue } : {}),
            soldAt: null,
            outOfStock: false,
          },
        });
      }),
    );
  }
  await prisma.setting.create({ data: { key: KEY, value: { at: new Date().toISOString(), products: rows.length } } });
  console.log(`Stock: ${rows.length} products set to ${QTY} in stock.`);
}

const PLACEHOLDER_PHONE = /^\+9198000000\d0$/; // the seed's made-up shop and team numbers

/**
 * The client's real business details (Information Sheet, 24 Dec) in place of the seed's Pune placeholders: invoice
 * and website details, the WhatsApp numbers enquiries go to, and the two sample stores taken off "Visit us". Each is
 * changed only while it still holds the seed's value.
 */
async function refreshCompany(prisma: PrismaClient) {
  const store = await prisma.setting.findUnique({ where: { key: 'store' } });
  const v = (store?.value ?? {}) as Record<string, unknown>;
  if (store && v.phone === '+919800000000' && v.email === 'care@sahyadripearls.test') {
    await prisma.setting.update({
      where: { key: 'store' },
      data: {
        value: {
          ...v,
          legalName: COMPANY.legalName,
          gstin: v.gstin ?? COMPANY.gstin,
          address: `${COMPANY.legalName}, ${COMPANY.address}`,
          phone: COMPANY.phone,
          email: COMPANY.email,
          whatsapp: COMPANY.whatsapp,
          mapUrl: 'https://maps.google.com/?q=Latawan,+Mandangad,+Ratnagiri,+Maharashtra+415202',
        } as Prisma.InputJsonValue,
      },
    });
    console.log('Company details: store settings updated.');
  }
  const numbers = await prisma.whatsAppNumber.findMany({ select: { id: true, phone: true } });
  const fake = numbers.filter((w) => PLACEHOLDER_PHONE.test(w.phone)).map((w) => w.id);
  if (fake.length) await prisma.whatsAppNumber.updateMany({ where: { id: { in: fake } }, data: { phone: COMPANY.whatsapp } });
  await prisma.franchise.updateMany({
    where: { address: { in: ['Lane 6, Koregaon Park, Pune 411001', 'Hill Road, Bandra West, Mumbai 400050'] }, showInStoreList: true },
    data: { showInStoreList: false },
  });
}

// The farms (Information Sheet "Farms" tab and the client's "Pearl Farms" Drive folder of logos, 24 Dec).
const FARMS: Array<[name: string, slug: string, logo: string]> = [
  ['Swastik Pearl Farm', 'swastik-pearl-farm', 'swastik-pearl-farm'],
  ['Swati Pearl Farm', 'swati-pearl-farm', 'swati-pearl-farm'],
  ['Nilgiri Pearl Farm', 'nilgiri-pearl-farm', 'nilgiri-farms'],
  ['Jeeva Pearl Farm', 'jeeva-pearl-farm', 'jeeva-pearl-farms'],
  ['Spandan Pearl Farm', 'spandan-pearl-farm', 'spandan-pearl-farm'],
  ['Yaashovanaa Pearls Farm', 'yaashovanaa-pearls-farm', 'yaashovanaa-pearls-farm'],
  ['Nisarg Agro Pearl', 'nisarg-agro-pearl', 'nisarg-agro-pearl'],
  ['Prishayra Konkan Pearls Farming', 'prishayra-konkan-pearls', 'prishayra-konkan-pearls'],
  ['Reion Aqua Farms', 'reion-aqua-farms', 'reion-aqua-farms'],
  ['Prabhu Pearl Farming', 'prabhu-pearl-farming', 'prabhu-pearl-farming'],
  ['Anvi Pearl Farm', 'anvi-pearl-farm', 'anvi-pearl-farm'],
  ['Aquaradian Pearl Farm', 'aquaradian-pearl-farm', 'aquaradian-pearl-farm'],
  ['Yoshi Pearl Farm', 'yoshi-pearl-farm', 'yoshi-pearl-farm'],
];
const FARM_SUMMARY = 'Genuine pearls cultivated within living mussels, grown for Sahyadri Pearls.';
const FARM_STORY = (name: string) =>
  `${name} is one of the pearl farms behind Sahyadri Pearls. Pearls are cultivated within living mussels over a 2+ year cycle, then cleaned, assessed and selected before they become jewellery.`;
// What the seed first wrote for the four partner farms (place and grade lines were placeholders, not farm facts).
const SEEDED_FARM_PLACES = ['Nashik, Maharashtra', 'Kolhapur, Maharashtra', 'Satara, Maharashtra', 'Sindhudurg, Maharashtra'];

/**
 * Farm logos in place of stock photos, the farms the client listed added, and the two sample farms taken down.
 * A farm the owner has edited (its own photo or place) is left as it is.
 */
async function refreshFarms(prisma: PrismaClient) {
  let n = 0;
  for (const [i, [name, slug, logo]] of FARMS.entries()) {
    const heroImageUrl = `/farms/${logo}.webp`;
    const f = await prisma.farm.findUnique({ where: { slug }, select: { id: true, heroImageUrl: true, location: true, summary: true } });
    if (!f) {
      await prisma.farm.create({
        data: { name, slug, location: 'Maharashtra', summary: FARM_SUMMARY, story: FARM_STORY(name), heroImageUrl, galleryUrls: [], sortOrder: 3 + i },
      });
      n++;
    } else if (!f.heroImageUrl || f.heroImageUrl.startsWith('https://images.unsplash.com/')) {
      const placeholder = SEEDED_FARM_PLACES.includes(f.location);
      await prisma.farm.update({
        where: { id: f.id },
        data: {
          heroImageUrl,
          ...(placeholder ? { location: 'Maharashtra', summary: FARM_SUMMARY, story: FARM_STORY(name) } : {}),
        },
      });
      n++;
    }
  }
  // The sample farms (Mulshi Lake, Konkan Coast) were examples, not real farms: off the shop while untouched.
  const samples = await prisma.farm.updateMany({
    where: { slug: { in: ['mulshi-lake-farm', 'konkan-coast-farm'] }, isActive: true, heroImageUrl: { startsWith: 'https://images.unsplash.com/' } },
    data: { isActive: false },
  });
  if (n || samples.count) console.log(`Farms: ${n} updated or added, ${samples.count} sample farm(s) taken down.`);
}

export interface StockFix {
  sku: string;
  name: string;
  category?: string;
  design?: string | null;
  pearlMm?: number | null;
  netwt?: number | null;
  grwt?: number | null;
  purity?: number | null;
  image: string | null;
  /** The photo the first import gave this piece, when it differs from the sheet's own (or the piece is hidden). */
  was?: string | null;
  /** The sheet's only picture of this piece is a 3D drawing or an empty mount: kept out of the shop until it has a
   *  real photograph. */
  hide?: boolean;
}

export interface StockDetail extends StockFix {
  pricePaise: number;
  wasPrice?: number;
  wasB2b?: number | null;
  pcs?: number | null;
  ringSize?: string | null;
  stone?: string | null;
}

/**
 * Stock-register details on the live shop: the selling price is the sheet's GRAND TOTAL (client, 23 Dec), and the
 * register's design code, pearl count, side stones and ring size are filled in. A price is changed only while it is
 * still the first import's; details only where empty.
 */
export async function repairStockDetails(prisma: PrismaClient, pieces: StockDetail[]): Promise<void> {
  let prices = 0;
  let details = 0;
  for (let i = 0; i < pieces.length; i += 200) {
    const batch = pieces.slice(i, i + 200);
    const bySku = new Map(batch.map((p) => [p.sku, p]));
    const rows = await prisma.product.findMany({
      where: { sku: { in: batch.map((p) => p.sku) } },
      select: { id: true, sku: true, pricePaise: true, b2bPricePaise: true, designCode: true, sizes: true, quantity: true, priceFollowsMetalRate: true },
    });
    for (const r of rows) {
      const p = bySku.get(r.sku)!;
      const data: Prisma.ProductUpdateInput = {};
      if (p.wasPrice != null && r.pricePaise === p.wasPrice && p.pricePaise !== r.pricePaise && !r.priceFollowsMetalRate) {
        data.pricePaise = p.pricePaise;
        if (r.b2bPricePaise === (p.wasB2b ?? null)) data.b2bPricePaise = null;
        prices++;
      }
      if (r.designCode == null) {
        data.designCode = p.design ?? null;
        data.pearlCount = p.pcs ?? null;
        data.stoneDetail = p.stone ?? null;
        if (p.ringSize && r.sizes == null) data.sizes = [{ label: p.ringSize, quantity: r.quantity }];
        details++;
      }
      if (Object.keys(data).length) await prisma.product.update({ where: { id: r.id }, data });
    }
  }
  if (prices || details) console.log(`Stock list: ${prices} price(s) set to the sheet's grand total, ${details} piece(s) given register details.`);
}

/** What the first import wrote as a stock piece's description (an internal register note). */
export function stockRegisterNote(p: StockFix): string {
  return `From our ready stock register (${p.sku.replace('SPF-', '')}${p.design ? `, design ${p.design}` : ''}). 92.5 sterling silver with a cultured pearl${p.pearlMm ? ` of ${p.pearlMm} mm` : ''}.`;
}

/** Customer-facing description of a stock piece, from the stock sheet's own figures only. */
export function stockDescription(p: StockFix): string {
  const metal = `${p.purity ?? 92.5} sterling silver`;
  const pearl = p.pearlMm ? `${p.pearlMm} mm genuine cultured pearl` : 'genuine cultured pearl';
  const what =
    p.category === 'earrings'
      ? `A pair of earrings in ${metal}, each set with a ${pearl}.`
      : p.category === 'rings'
        ? `A ring in ${metal}, set with a ${pearl}.`
        : `A piece in ${metal}, set with a ${pearl}.`;
  const weight = p.netwt ? ` Metal weight ${p.netwt} g${p.grwt ? ` (${p.grwt} g with the pearl)` : ''}.` : '';
  return `${what} Pearls form inside living mussels, so every pearl has its own lustre, shape and surface.${weight} Ready stock: one piece, dispatched with insured delivery.${p.design ? ` Design ${p.design}.` : ''}`;
}

/** Each stock piece gets the photo from its own row of the stock sheet; drawing-only pieces are unpublished. */
export async function repairRealStock(prisma: PrismaClient, pieces: StockFix[]): Promise<void> {
  // Register notes shown as descriptions become customer copy (only where still the import's own text).
  let texts = 0;
  for (let i = 0; i < pieces.length; i += 200) {
    const batch = pieces.slice(i, i + 200);
    const rows = await prisma.product.findMany({ where: { sku: { in: batch.map((p) => p.sku) } }, select: { id: true, sku: true, description: true } });
    const bySku = new Map(batch.map((p) => [p.sku, p]));
    for (const r of rows) {
      const p = bySku.get(r.sku)!;
      if (r.description === stockRegisterNote(p)) {
        await prisma.product.update({ where: { id: r.id }, data: { description: stockDescription(p) } });
        texts++;
      }
    }
  }
  if (texts) console.log(`Stock list: ${texts} description(s) rewritten for customers.`);
  const fixes = pieces.filter((p) => p.was !== undefined || p.hide);
  if (!fixes.length) return;
  const rows = await prisma.product.findMany({
    where: { sku: { in: fixes.map((p) => p.sku) } },
    select: { id: true, sku: true, status: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { id: true, url: true } } },
  });
  const bySku = new Map(rows.map((r) => [r.sku, r]));
  const url = (f: string | null | undefined) => (f ? `/media/real/${f}` : null);
  let photos = 0;
  let hidden = 0;
  for (const p of fixes) {
    const row = bySku.get(p.sku);
    if (!row) continue;
    const main = row.images[0] ?? null;
    // Untouched since the first import: still the photo (or no photo) that import gave it.
    if ((main?.url ?? null) !== url(p.was)) continue;
    if (p.image && url(p.image) !== url(p.was)) {
      if (main) await prisma.productImage.update({ where: { id: main.id }, data: { url: url(p.image)! } });
      else
        await prisma.productImage.create({
          data: { productId: row.id, url: url(p.image)!, kind: 'MAIN', alt: p.name, sortOrder: 0 },
        });
      photos++;
    }
    if (p.hide && row.status === 'PUBLISHED') {
      await prisma.product.update({ where: { id: row.id }, data: { status: 'UNPUBLISHED' } });
      hidden++;
    }
  }
  if (photos || hidden) console.log(`Stock list: ${photos} photo(s) corrected, ${hidden} drawing-only piece(s) hidden.`);
}
