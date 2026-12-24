import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Prisma } from '@sahyadri/db';
import { Public } from '../../common/decorators';
import { notFound } from '../../common/errors';
import { PrismaService } from '../../prisma/prisma.service';
import { cleanPin } from '../network/franchise-areas';

const csvList = z
  .string()
  .optional()
  .transform((s) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []));

export const productQuery = z.object({
  category: z.string().optional(),
  collection: z.string().optional(),
  farm: z.string().optional(),
  city: z.string().optional(),
  /** The shopper's PIN code: a franchise's pieces are shown only inside its allotted PIN codes */
  pin: z.string().optional(),
  shape: csvList,
  colour: csvList,
  caratMin: z.coerce.number().min(0).optional(),
  caratMax: z.coerce.number().min(0).optional(),
  priceMin: z.coerce.number().int().min(0).optional(),
  priceMax: z.coerce.number().int().min(0).optional(),
  q: z.string().trim().max(120).optional(),
  inStock: z.enum(['true']).optional(),
  exclusive: z.enum(['true']).optional(),
  ids: csvList,
  sort: z.enum(['recommended', 'newest', 'price_asc', 'price_desc', 'carat_asc', 'carat_desc', 'featured']).default('recommended'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(24),
});
export type ProductQuery = z.infer<typeof productQuery>;

export const CARD_SELECT = {
  id: true,
  slug: true,
  name: true,
  sku: true,
  pricePaise: true,
  compareAtPaise: true,
  priceOnRequest: true,
  caratWeight: true,
  shape: true,
  colour: true,
  metal: true,
  stockType: true,
  quantity: true,
  outOfStock: true,
  sizes: true,
  soldAt: true,
  publishedAt: true,
  isExclusive: true,
  videoUrl: true,
  farm: { select: { name: true, slug: true, isActive: true } },
  collection: { select: { name: true, slug: true } },
  category: { select: { name: true, slug: true } },
  images: { orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }], take: 2, select: { url: true, variants: true, alt: true, width: true, height: true } },
} satisfies Prisma.ProductSelect;

type CardRow = Prisma.ProductGetPayload<{ select: typeof CARD_SELECT }>;

/** What the public sees for a product: never costs; price hidden when "price on request". */
export function toCard(p: CardRow) {
  const sold = p.stockType === 'UNIQUE' && !!p.soldAt;
  const available = !sold && !p.outOfStock && p.quantity > 0;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    pricePaise: p.priceOnRequest ? null : p.pricePaise,
    compareAtPaise: p.priceOnRequest ? null : p.compareAtPaise,
    priceOnRequest: p.priceOnRequest,
    caratWeight: p.caratWeight ? Number(p.caratWeight) : null,
    shape: p.shape,
    colour: p.colour,
    metal: p.metal,
    isUnique: p.stockType === 'UNIQUE',
    sizes: Array.isArray(p.sizes)
      ? (p.sizes as Array<{ label: string; quantity: number }>).map((x) => ({ label: x.label, available: x.quantity > 0 }))
      : null,
    isExclusive: p.isExclusive,
    videoUrl: p.videoUrl,
    isSold: sold,
    available,
    farm: p.farm?.isActive ? { name: p.farm.name, slug: p.farm.slug } : null,
    collection: p.collection,
    category: p.category,
    images: p.images,
  };
}

/**
 * A design's finishes (yellow, rose and white gold) are separate products whose SKUs share the design code:
 * SP-JRP-01-1, SP-JRP-01-2, SP-JRP-01-3. Each finish keeps its own photos, price, stock and SKU, so choosing one on
 * the site switches to that product and the cart always gets the finish that was chosen.
 */
export const designOf = (sku: string) => /^(.+)-(\d+)$/.exec(sku)?.[1] ?? null;

/** A design's name without its finish: "Filigree Crown Pearl Ring · Rose Gold" → "filigree crown pearl ring". */
const baseName = (name: string) => name.split('·')[0].trim().toLowerCase();

/**
 * The key that ties a design's finishes together: the shared design code AND the shared name. Both must match, so
 * unrelated pieces whose SKUs merely end in a number (SP-RI-0013, SP-RI-0014…) are never offered as finishes.
 */
export const finishKey = (sku: string, name: string) => {
  const d = designOf(sku);
  return d && name.includes('·') ? `${d}|${baseName(name)}` : null;
};

/** "Yellow Gold finish" → "Yellow Gold"; falls back to the part of the name after "·". */
export function finishLabel(metal: string | null, name: string) {
  const fromMetal = (metal ?? '').replace(/\s*finish\s*$/i, '').trim();
  return fromMetal || name.split('·')[1]?.trim() || null;
}

const FINISH_RANK = (label: string | null) => {
  const l = (label ?? '').toLowerCase();
  const i = ['yellow', 'rose', 'white'].findIndex((k) => l.includes(k));
  return i < 0 ? 9 : i;
};

const FINISH_SELECT = {
  id: true,
  slug: true,
  sku: true,
  name: true,
  metal: true,
  pricePaise: true,
  priceOnRequest: true,
  stockType: true,
  soldAt: true,
  outOfStock: true,
  quantity: true,
  images: { orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }], take: 1, select: { url: true, variants: true } },
} satisfies Prisma.ProductSelect;

export type FinishOption = {
  id: string;
  slug: string;
  sku: string;
  label: string | null;
  image: { url: string; variants: Prisma.JsonValue } | null;
  pricePaise: number | null;
  priceOnRequest: boolean;
  available: boolean;
};

/** The finishes of every design among these rows that the shopper may see (designs with one finish get none). */
export async function finishesFor(prisma: PrismaService, items: Array<{ sku: string; name: string }>, where: Prisma.ProductWhereInput) {
  const keys = new Set(items.map((i) => finishKey(i.sku, i.name)).filter((k): k is string => !!k));
  const designs = [...new Set([...keys].map((k) => k.split('|')[0]))];
  const out = new Map<string, FinishOption[]>();
  if (!designs.length) return out;
  const rows = await prisma.product.findMany({
    where: { AND: [where, { OR: designs.map((d) => ({ sku: { startsWith: `${d}-` } })) }] },
    select: FINISH_SELECT,
  });
  for (const r of rows) {
    const d = finishKey(r.sku, r.name);
    if (!d || !keys.has(d)) continue;
    const sold = r.stockType === 'UNIQUE' && !!r.soldAt;
    const list = out.get(d) ?? [];
    list.push({
      id: r.id,
      slug: r.slug,
      sku: r.sku,
      label: finishLabel(r.metal, r.name),
      image: r.images[0] ?? null,
      pricePaise: r.priceOnRequest ? null : r.pricePaise,
      priceOnRequest: r.priceOnRequest,
      available: !sold && !r.outOfStock && r.quantity > 0,
    });
    out.set(d, list);
  }
  for (const [d, list] of out) {
    if (list.length < 2) out.delete(d);
    else list.sort((a, b) => FINISH_RANK(a.label) - FINISH_RANK(b.label) || a.sku.localeCompare(b.sku));
  }
  return out;
}

/** Cards with each design's finishes attached (one extra query for the whole list). */
export async function toCardsWithFinishes(prisma: PrismaService, rows: CardRow[], where: Prisma.ProductWhereInput) {
  const fin = await finishesFor(prisma, rows, where);
  return rows.map((r) => ({ ...toCard(r), finishes: fin.get(finishKey(r.sku, r.name) ?? '') ?? null }));
}

/**
 * Products the public may see in a city: published, not archived, and available to that address (client, 27 Oct) —
 * shown in that city by hand, own stock sold everywhere, or a piece whose vendor serves that city. A vendor's
 * pieces never appear outside the vendor's cities (unless "Where to display" says otherwise by hand).
 *
 * A franchise's own pieces (client meeting, 4 Nov) are shown only to shoppers in that franchise's area: their PIN
 * code is one allotted to it, or, when they have not given a PIN code, their city is one the franchise serves.
 */
export function publicWhere(cityId?: string | null, pin?: string | null): Prisma.ProductWhereInput {
  return {
    status: 'PUBLISHED',
    archivedAt: null,
    // Business-only pieces are shown to approved business buyers in their account, not in the public store.
    b2bOnly: false,
    category: { isActive: true, archivedAt: null },
    ...deliverableWhere(cityId, pin),
  };
}

/**
 * Where a piece may go: the location half of publicWhere, also used by the cart and checkout so a piece seen in one
 * place (or added before the shopper changed city or PIN code) is not sold to an address outside its area.
 */
export function deliverableWhere(cityId?: string | null, pin?: string | null): Prisma.ProductWhereInput {
  const code = cleanPin(pin);
  const cityRule: Prisma.ProductWhereInput = cityId
    ? {
        OR: [
          { cities: { some: { cityId } } },
          { cities: { none: {} }, vendorId: null },
          { cities: { none: {} }, vendor: { isActive: true, OR: [{ cities: { none: {} } }, { cities: { some: { cityId } } }] } },
        ],
      }
    : // No city yet (sitemap, farm and collection counts): anywhere it could be sold — not a stopped vendor's stock.
      { OR: [{ vendorId: null }, { vendor: { isActive: true } }, { cities: { some: {} } }] };
  const area: Prisma.FranchiseWhereInput = code ? { pincodes: { has: code } } : cityId ? { OR: [{ cityId }, { cities: { some: { cityId } } }] } : {};
  return { OR: [{ franchiseId: null, ...cityRule }, { franchise: { isActive: true, ...area } }] };
}

/** Whether a franchise's piece is for this shopper: same rule as publicWhere, for one product already loaded. */
export function franchiseServes(
  f: { isActive: boolean; cityId: string; pincodes: string[]; cities: Array<{ cityId: string }> },
  cityId: string | null,
  pin?: string | null,
): boolean {
  const code = cleanPin(pin);
  if (!f.isActive) return false;
  if (code) return f.pincodes.includes(code);
  return !cityId || f.cityId === cityId || f.cities.some((c) => c.cityId === cityId);
}

@ApiTags('catalogue (public)')
@Controller('catalogue')
export class PublicCatalogueController {
  constructor(private readonly prisma: PrismaService) {}

  private async cityId(slug?: string) {
    if (!slug) return null;
    return (await this.prisma.city.findFirst({ where: { slug, isActive: true }, select: { id: true } }))?.id ?? null;
  }

  /** Full-text search ids, best match first. SKU prefix matches rank first. */
  private async searchIds(q: string): Promise<string[]> {
    const sku = q.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    // Hyphens join words only inside a term ("near-round"); a term made of hyphens alone would break to_tsquery.
    const terms = q.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).map((t) => t.replace(/^-+|-+$/g, '')).filter(Boolean).map((t) => `${t}:*`).join(' & ');
    if (!terms && !sku) return [];
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "Product"
      WHERE (${sku} <> '' AND sku LIKE ${sku + '%'})
         OR (${terms} <> '' AND "searchVector" @@ to_tsquery('english', ${terms || 'x'}))
         OR (${terms} <> '' AND "searchVector" @@ to_tsquery('simple', ${terms || 'x'}))
      ORDER BY (sku LIKE ${sku + '%'}) DESC,
               ts_rank("searchVector", to_tsquery('english', ${terms || 'x'})) DESC
      LIMIT 500`;
    return rows.map((r) => r.id);
  }

  async findProducts(q: ProductQuery) {
    const cityId = await this.cityId(q.city);
    const and: Prisma.ProductWhereInput[] = [publicWhere(cityId, q.pin)];
    if (q.category) and.push({ category: { slug: q.category } });
    if (q.collection) and.push({ collection: { slug: q.collection } });
    if (q.farm) {
      const farms = q.farm.split(',').map((f) => f.trim()).filter(Boolean);
      and.push({ farm: { slug: farms.length > 1 ? { in: farms } : farms[0] } });
    }
    if (q.shape.length) and.push({ shape: { in: q.shape, mode: 'insensitive' } });
    if (q.colour.length) and.push({ colour: { in: q.colour, mode: 'insensitive' } });
    if (q.caratMin != null || q.caratMax != null)
      and.push({ caratWeight: { ...(q.caratMin != null ? { gte: q.caratMin } : {}), ...(q.caratMax != null ? { lte: q.caratMax } : {}) } });
    if (q.priceMin != null || q.priceMax != null)
      and.push({ priceOnRequest: false, pricePaise: { ...(q.priceMin != null ? { gte: q.priceMin } : {}), ...(q.priceMax != null ? { lte: q.priceMax } : {}) } });
    if (q.inStock) and.push({ soldAt: null, outOfStock: false, quantity: { gt: 0 } });
    if (q.exclusive) and.push({ isExclusive: true });
    if (q.ids.length) and.push({ id: { in: q.ids } });
    let ranked: string[] | null = null;
    if (q.q) {
      ranked = await this.searchIds(q.q);
      and.push({ id: { in: ranked } });
    }
    const where: Prisma.ProductWhereInput = { AND: and };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      q.sort === 'price_asc'
        ? [{ priceOnRequest: 'asc' }, { pricePaise: 'asc' }]
        : q.sort === 'price_desc'
          ? [{ priceOnRequest: 'asc' }, { pricePaise: 'desc' }]
          : q.sort === 'carat_asc'
            ? [{ caratWeight: { sort: 'asc', nulls: 'last' } }]
            : q.sort === 'carat_desc'
              ? [{ caratWeight: { sort: 'desc', nulls: 'last' } }]
              : q.sort === 'featured'
                ? [{ isFeatured: 'desc' }, { sortOrder: 'asc' }]
                : q.sort === 'newest'
                  ? [{ publishedAt: 'desc' }]
                  : // Recommended (the default): the house collections first, in their admin order, then featured, then new.
                    [{ collection: { sortOrder: 'asc' } }, { isFeatured: 'desc' }, { publishedAt: 'desc' }];
    // Sold pieces go last so the grid leads with what can be bought.
    const total = await this.prisma.product.count({ where });
    let rows: CardRow[];
    if (ranked && q.sort === 'recommended') {
      const all = await this.prisma.product.findMany({ where, select: CARD_SELECT });
      const pos = new Map(ranked.map((id, i) => [id, i]));
      all.sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
      rows = all.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
    } else {
      rows = await this.prisma.product.findMany({
        where,
        select: CARD_SELECT,
        orderBy: [{ soldAt: { sort: 'desc', nulls: 'first' } }, ...orderBy, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      });
    }
    return { items: await toCardsWithFinishes(this.prisma, rows, publicWhere(cityId, q.pin)), total, page: q.page, pageSize: q.pageSize };
  }

  @Public()
  @Get('products')
  products(@Query() raw: Record<string, string>) {
    return this.findProducts(productQuery.parse(raw));
  }

  /** Facet values for the filter panel, given the current category/collection/farm. */
  @Public()
  @Get('filters')
  async filters(@Query() raw: Record<string, string>) {
    const q = productQuery.parse(raw);
    const cityId = await this.cityId(q.city);
    const where: Prisma.ProductWhereInput = {
      AND: [
        publicWhere(cityId, q.pin),
        q.category ? { category: { slug: q.category } } : {},
        q.collection ? { collection: { slug: q.collection } } : {},
        q.farm ? { farm: { slug: q.farm } } : {},
      ],
    };
    const [shapes, colours, agg, farms, collections, categories] = await Promise.all([
      this.prisma.product.groupBy({ by: ['shape'], where, _count: { _all: true }, orderBy: { shape: 'asc' } }),
      this.prisma.product.groupBy({ by: ['colour'], where, _count: { _all: true }, orderBy: { colour: 'asc' } }),
      this.prisma.product.aggregate({ where: { AND: [where, { priceOnRequest: false }] }, _min: { pricePaise: true, caratWeight: true }, _max: { pricePaise: true, caratWeight: true } }),
      this.prisma.product.groupBy({ by: ['farmId'], where, _count: { _all: true } }),
      this.prisma.product.groupBy({ by: ['collectionId'], where, _count: { _all: true } }),
      this.prisma.product.groupBy({ by: ['categoryId'], where, _count: { _all: true } }),
    ]);
    const [farmRows, colRows, catRows] = await Promise.all([
      this.prisma.farm.findMany({ where: { id: { in: farms.map((f) => f.farmId!).filter(Boolean) }, isActive: true }, select: { id: true, name: true, slug: true } }),
      this.prisma.collection.findMany({ where: { id: { in: collections.map((c) => c.collectionId!).filter(Boolean) }, isActive: true }, select: { id: true, name: true, slug: true } }),
      this.prisma.category.findMany({ where: { id: { in: categories.map((c) => c.categoryId) } }, select: { id: true, name: true, slug: true, sortOrder: true }, orderBy: { sortOrder: 'asc' } }),
    ]);
    const count = <T extends { _count: { _all: number } }>(rows: T[], key: keyof T, id: string) => rows.find((r) => r[key] === id)?._count._all ?? 0;
    return {
      shapes: shapes.filter((s) => s.shape).map((s) => ({ value: s.shape!, count: s._count._all })),
      colours: colours.filter((c) => c.colour).map((c) => ({ value: c.colour!, count: c._count._all })),
      price: { min: agg._min.pricePaise ?? 0, max: agg._max.pricePaise ?? 0 },
      carat: { min: Number(agg._min.caratWeight ?? 0), max: Number(agg._max.caratWeight ?? 0) },
      farms: farmRows.map((f) => ({ ...f, count: count(farms, 'farmId', f.id) })),
      collections: colRows.map((c) => ({ ...c, count: count(collections, 'collectionId', c.id) })),
      categories: catRows.map((c) => ({ id: c.id, name: c.name, slug: c.slug, count: count(categories, 'categoryId', c.id) })),
    };
  }

  @Public()
  @Get('products/:slug')
  async product(@Param('slug') slug: string, @Query('city') citySlug?: string, @Query('pin') pin?: string) {
    const cityId = await this.cityId(citySlug);
    const p = await this.prisma.product.findFirst({
      where: { slug, status: 'PUBLISHED', archivedAt: null },
      include: {
        images: { orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] },
        farm: { select: { name: true, slug: true, location: true, summary: true, story: true, heroImageUrl: true, isActive: true } },
        vendor: { select: { isActive: true, cities: { select: { cityId: true } } } },
        franchise: { select: { isActive: true, cityId: true, pincodes: true, cities: { select: { cityId: true } } } },
        collection: { select: { name: true, slug: true } },
        category: { select: { name: true, slug: true } },
        certificates: { where: { revokedAt: null }, select: { code: true }, take: 1 },
        relatedFrom: { where: { related: publicWhere(cityId, pin) }, orderBy: { sortOrder: 'asc' }, include: { related: { select: CARD_SELECT } } },
        stockHolds: { where: { status: 'ACTIVE', expiresAt: { gt: new Date() } }, select: { id: true }, take: 1 },
        cities: { select: { cityId: true } },
      },
    });
    if (!p) throw notFound('Product');
    const [reviews, agg] = await Promise.all([
      this.prisma.review.findMany({
        where: { productId: p.id, status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, rating: true, title: true, body: true, photoUrls: true, createdAt: true, customer: { select: { user: { select: { name: true } } } } },
      }),
      this.prisma.review.aggregate({ where: { productId: p.id, status: 'APPROVED' }, _avg: { rating: true }, _count: { _all: true } }),
    ]);
    let related: CardRow[] = p.relatedFrom.map((r) => r.related);
    // Fill up with pieces from the same collection first, then the same category.
    for (const scope of [p.collectionId ? { collectionId: p.collectionId } : null, { categoryId: p.categoryId }]) {
      if (!scope || related.length >= 4) continue;
      const more = await this.prisma.product.findMany({
        where: { AND: [publicWhere(cityId, pin), scope, { id: { notIn: [p.id, ...related.map((r) => r.id)] } }, { soldAt: null }] },
        select: CARD_SELECT,
        take: 4 - related.length,
        orderBy: { publishedAt: 'desc' },
      });
      related = [...related, ...more];
    }
    const card = toCard(p);
    const visible = publicWhere(cityId, pin);
    const [finishMap, relatedCards] = await Promise.all([
      finishesFor(this.prisma, [p], visible),
      toCardsWithFinishes(this.prisma, related, visible),
    ]);
    const reserved = card.available && p.stockType === 'UNIQUE' && p.stockHolds.length > 0;
    return {
      ...card,
      description: p.description,
      lustre: p.lustre,
      surface: p.surface,
      grade: p.grade,
      sizeMm: p.sizeMm ? Number(p.sizeMm) : null,
      certification: p.certification,
      netWeight: p.netWeight ? Number(p.netWeight) : null,
      grossWeight: p.grossWeight ? Number(p.grossWeight) : null,
      pearlCount: p.pearlCount,
      designCode: p.designCode,
      stoneDetail: p.stoneDetail,
      certificateCode: p.certificates[0]?.code ?? p.certificateNumber ?? null,
      /** Lab certificate entered with the piece (number and a PDF or photo of it) */
      certificateNumber: p.certificateNumber,
      certificateUrl: p.certificateUrl,
      videoUrl: p.videoUrl,
      images: p.images.map((i) => ({ url: i.url, variants: i.variants, alt: i.alt ?? p.name, kind: i.kind, width: i.width, height: i.height })),
      // A farm taken off the shop is not named on its pieces.
      farm: p.farm?.isActive ? { ...p.farm, isActive: undefined } : null,
      /** A unique piece in someone else's checkout right now. */
      reserved,
      // A franchise's own piece: only in its area (its PIN codes, or its cities when no PIN code is known).
      availableInCity: p.franchise
        ? franchiseServes(p.franchise, cityId, pin)
        : !cityId ||
          (p.cities.length > 0
            ? p.cities.some((c) => c.cityId === cityId)
            : // No "Where to display" rows: own stock goes everywhere; a vendor's piece follows the vendor's cities.
              !p.vendor || (p.vendor.isActive && (p.vendor.cities.length === 0 || p.vendor.cities.some((c) => c.cityId === cityId)))),
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      rating: { average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null, count: agg._count._all },
      reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, title: r.title, body: r.body, photoUrls: r.photoUrls, createdAt: r.createdAt, name: r.customer.user.name.split(' ')[0] })),
      related: relatedCards,
      /** The same design in its other finishes (this one included), each its own product. */
      finishes: finishMap.get(finishKey(p.sku, p.name) ?? '') ?? null,
      finishLabel: finishLabel(p.metal, p.name),
      updatedAt: p.updatedAt,
    };
  }

  @Public()
  @Get('categories')
  categories() {
    return this.prisma.category.findMany({
      where: { isActive: true, archivedAt: null },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, slug: true, description: true, imageUrl: true, seoTitle: true, seoDescription: true, cities: { select: { city: { select: { slug: true } } } } },
    });
  }

  @Public()
  @Get('categories/:slug')
  async category(@Param('slug') slug: string) {
    const c = await this.prisma.category.findFirst({ where: { slug, isActive: true, archivedAt: null }, select: { id: true, name: true, slug: true, description: true, imageUrl: true, seoTitle: true, seoDescription: true, updatedAt: true } });
    if (!c) throw notFound('Category');
    return c;
  }

  @Public()
  @Get('collections')
  collections() {
    return this.prisma.collection.findMany({ where: { isActive: true, archivedAt: null }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, slug: true, description: true, imageUrl: true, isFeatured: true } });
  }

  @Public()
  @Get('collections/:slug')
  async collection(@Param('slug') slug: string) {
    const c = await this.prisma.collection.findFirst({ where: { slug, isActive: true, archivedAt: null } });
    if (!c) throw notFound('Collection');
    return c;
  }

  @Public()
  @Get('farms')
  async farms(@Query('city') citySlug?: string, @Query('pin') pin?: string) {
    // Counts what this shopper can actually buy: their city and PIN code decide vendor and franchise pieces.
    const where = publicWhere(await this.cityId(citySlug), pin);
    return this.prisma.farm.findMany({
      where: { isActive: true, archivedAt: null },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, slug: true, location: true, summary: true, heroImageUrl: true, _count: { select: { products: { where } } } },
    });
  }

  @Public()
  @Get('farms/:slug')
  async farm(@Param('slug') slug: string, @Query('city') citySlug?: string, @Query('pin') pin?: string) {
    const f = await this.prisma.farm.findFirst({ where: { slug, isActive: true, archivedAt: null } });
    if (!f) throw notFound('Farm');
    // Same pieces the shopper sees elsewhere: a franchise's own pieces only in its area.
    const visible = publicWhere(await this.cityId(citySlug), pin);
    const products = await this.prisma.product.findMany({ where: { AND: [visible, { farmId: f.id }] }, select: CARD_SELECT, orderBy: [{ soldAt: { sort: 'desc', nulls: 'first' } }, { publishedAt: 'desc' }], take: 48 });
    return { ...f, latitude: f.latitude ? Number(f.latitude) : null, longitude: f.longitude ? Number(f.longitude) : null, products: await toCardsWithFinishes(this.prisma, products, visible) };
  }
}
