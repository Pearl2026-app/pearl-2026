import Link from 'next/link';
import { OceanExperience, type FeaturedPiece } from '@/components/cinematic/ocean-experience';
import { PearlJourney } from '@/components/cinematic/pearl-journey';
import { isFarmLogo } from '@/lib/farm-image';
import { formatINR } from '@sahyadri/shared';
import { CategoryTiles, CenterHeading, FinishTabs, OutlineLink, ProductRail } from '@/components/home-store';
import { LocationGate } from '@/components/location-gate';
import { NacreHero } from '@/components/nacre-hero';
import { Underwater } from '@/components/underwater';
import { IconFor } from '@/components/icons';
import { Container } from '@/components/ui';
import { JsonLd, meta, SITE_URL } from '@/lib/seo';
import { cityFromCookie, get, pinFromCookie, getSite } from '@/lib/server-api';
import type { ProductCard } from '@/lib/types';

interface Banner {
  id: string;
  title: string | null;
  subtitle: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string | null;
  placement: string;
}
interface Home {
  banners: Banner[];
  blocks: Record<string, { title: string | null; kind: string; data: any }>;
  featured: ProductCard[];
  newest: ProductCard[];
  farms?: Array<{
    name: string;
    slug: string;
    location: string;
    summary: string | null;
    heroImageUrl: string | null;
    productCount: number;
  }>;
  exclusive?: ProductCard[];
  testimonials: Array<{
    id: string;
    name: string;
    city: string | null;
    quote: string;
    rating: number | null;
  }>;
}

const USE_NACRE_HERO: boolean = true;

export const metadata = meta({
  title: 'Sahyadri Pearls · Pearl jewellery in gold',
  description:
    'Pearl jewellery by Sahyadri Pearls: our own designs in cultured pearl and gold, made to order, with insured delivery across India.',
  path: '/',
});

export default async function HomePage() {
  const [city, pin] = await Promise.all([cityFromCookie(), pinFromCookie()]);
  const where = new URLSearchParams({ ...(city ? { city } : {}), ...(pin ? { pin } : {}) });
  const [h, sig, site, cats] = await Promise.all([
    get<Home>(`/content/home${where.size ? `?${where}` : ''}`, { revalidate: 60 }),
    // The whole signature collection (51 pieces), for the banner, the tiles and the finish tabs.
    get<{ items: ProductCard[] }>(
      `/catalogue/products?${new URLSearchParams({ collection: 'signature', pageSize: '60', ...Object.fromEntries(where) })}`,
      { revalidate: 60 },
    ),
    getSite(),
    get<Array<{ slug: string; imageUrl: string | null }>>('/catalogue/categories', { revalidate: 300 }),
  ]);
  // A real piece's photo for each category bubble (client, 24 Dec), not the category's stock picture.
  const catSlugs = ['necklaces', 'earrings', 'rings', 'bracelets'];
  const catPieces = await Promise.all(
    catSlugs.map((slug) =>
      get<{ items: ProductCard[] }>(
        `/catalogue/products?${new URLSearchParams({ category: slug, pageSize: '40', inStock: 'true', ...Object.fromEntries(where) })}`,
        { revalidate: 300 },
      ),
    ),
  );
  if (!h) return null;
  const trust = h.blocks['home.trust'];
  const cta = h.blocks['home.custom_cta'];
  // The client's own signature collection leads the page; the older stock-list photos stay in the catalogue.
  const pool = [...(sig?.items ?? []), ...(h.exclusive ?? []), ...h.featured, ...h.newest].filter(
    (p, i, a) => a.findIndex((x) => x.id === p.id) === i,
  );
  const signature = pool.filter((p) => p.collection?.slug === 'signature' && p.images.length);
  const lead = signature.length ? signature : pool.filter((p) => p.images.length);
  const designOf = (p: { sku: string }) => p.sku.replace(/-\d+$/, '');
  const oneEach = lead.filter((p, i, a) => a.findIndex((x) => designOf(x) === designOf(p)) === i);
  const isEarring = (p: ProductCard) => p.category.slug === 'earrings';
  const isMens = (p: ProductCard) => /^men'?s /i.test(p.name);
  const img = (p?: ProductCard, n = 0) => p?.images[n]?.url ?? p?.images[0]?.url ?? null;
  const ring = oneEach.find((p) => !isEarring(p) && !isMens(p));
  const earring = oneEach.find(isEarring);

  // Shop by category: the client's own photographs where they exist, otherwise the category's picture.
  const photo = (p?: ProductCard) => (p?.images[0] ? (p.images[0].variants?.['800'] ?? p.images[0].url) : null);
  const own: Record<string, string | null> = Object.fromEntries(
    // The client's own photos only (sample pieces carry Unsplash stock photos), and not the piece the Signature tile shows.
    catSlugs.map((slug, k) => [
      slug,
      photo(
        catPieces[k]?.items.find(
          (p) => p.images.length && !/images\.unsplash\.com/.test(p.images[0]!.url) && p.collection?.slug !== 'signature',
        ) ?? catPieces[k]?.items.find((p) => p.images.length && !/images\.unsplash\.com/.test(p.images[0]!.url)),
      ),
    ]),
  );
  own.rings ??= img(ring);
  own.earrings ??= img(earring);
  const wanted: Array<[slug: string, label: string]> = [
    ['necklaces', 'Necklaces'],
    ['earrings', 'Earrings'],
    ['rings', 'Rings'],
    ['bracelets', 'Bracelets'],
  ];
  const categoryTiles = wanted.flatMap(([slug, label]) => {
    const c = cats?.find((x) => x.slug === slug);
    // Only categories with a real photo of one of our pieces get a bubble (no drawn placeholders); a category joins
    // by itself once its pieces have photos.
    const image = own[slug] ?? null;
    return c && image ? [{ label, href: `/jewellery/${slug}`, image }] : [];
  });
  const loved = oneEach.slice(0, 10);
  const crown = signature.find((p) => p.sku === 'SP-JRP-01-1');
  if (signature.length && img(crown ?? ring))
    categoryTiles.push({
      label: 'Signature Collection',
      href: '/collections/signature',
      image: img(crown ?? ring)!,
    });
  // The piece the film ends on, with its three gold finishes (one product per finish).
  const lead0 = crown ?? ring;
  const piece: FeaturedPiece | null = lead0
    ? {
        name: lead0.name.split(' · ')[0],
        text: 'A single cultured pearl in an open filigree crown, so the light reaches it from every side. Made to order.',
        price:
          lead0.priceOnRequest || lead0.pricePaise == null ? 'Price on request' : formatINR(lead0.pricePaise),
        href: `/product/${lead0.slug}`,
        finishes: signature
          .filter((p) => designOf(p) === designOf(lead0))
          .map((p) => ({
            label: (p.name.split(' · ')[1] ?? 'Gold').replace(/ finish$/i, ''),
            href: `/product/${p.slug}`,
            current: p.id === lead0.id,
          })),
      }
    : null;
  // The owner's own points (Admin → Content → home.trust) win; until they write them, only what the store's settings
  // actually say: delivery, the delivery window, returns, and a way to talk to us.
  const sf = site?.storefront;
  const trustItems = (trust?.data.items as Array<{ icon: string; title: string }> | undefined) ?? [
    { icon: 'truck', title: 'Insured delivery' },
    ...(sf?.deliveryMinDays && sf.deliveryMaxDays
      ? [{ icon: 'clock', title: `Ships in ${sf.deliveryMinDays}–${sf.deliveryMaxDays} days` }]
      : []),
    ...(site?.returns.windowDays
      ? [{ icon: 'return', title: `${site.returns.windowDays}-day returns` }]
      : []),
    ...(site?.whatsapp.default ? [{ icon: 'chat', title: 'Talk to us on WhatsApp' }] : []),
  ];

  return (
    <>
      {/* The first thing a new visitor meets: where should we deliver? */}
      <LocationGate />
      {/* NACRE-style hero: the opening film (the shell opens on a pearl; mob.mp4 / dek.mp4, Dec 22, as 120 stills
          each, watermark removed) scrubbed by the scroll, a dive, then a pearl in its oyster turning 360°. */}
      {USE_NACRE_HERO ? <NacreHero
          collectionHref={signature.length ? '/collections/signature' : '/jewellery'}
          film={{
            tall: { dir: '/nacre/film', count: 120, w: 720, h: 1280 },
            wide: { dir: '/nacre/film-wide', count: 120, w: 1200, h: 660 },
          }}
          depth="/nacre/photos/depth.webp"
        /> : <OceanExperience piece={piece} />}

      {/* Everything below the hero is under water. */}
      <Underwater>
      {/* Why buy here, in four lines (no band of its own: it sits on the same sea as everything else). */}
      <div>
        <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-y-5 px-4 py-6 lg:grid-cols-4 lg:px-8">
          {trustItems.slice(0, 4).map((t) => (
            <li key={t.title} className="flex items-center justify-center gap-3 text-center">
              <IconFor name={t.icon} className="shrink-0 text-gold" width={26} height={26} />
              <span className="text-[13px] text-ink lg:text-[14px]">{t.title}</span>
            </li>
          ))}
        </ul>
      </div>

      {categoryTiles.length > 0 && (
        <Container className="pt-14 lg:pt-20">
          <CenterHeading title="Shop by category" sub="Find the piece you have in mind" />
          <CategoryTiles tiles={categoryTiles} />
        </Container>
      )}


      {loved.length > 0 && (
        <Container className="pt-14 lg:pt-20">
          <CenterHeading title="The Signature Collection" sub="Real pearls. Grown with patience. Crafted with care." />
          <ProductRail products={loved} />
          <div className="mt-9 text-center">
            <OutlineLink href={signature.length ? '/collections/signature' : '/jewellery'}>
              View the collection
            </OutlineLink>
          </div>
        </Container>
      )}

      {/* The journey of a pearl: from the pearl alone to a finished pendant. */}
      <div className="mt-16 lg:mt-24">
        <PearlJourney href={signature.length ? '/collections/signature' : '/jewellery'} />
      </div>

      {/* Craft and origin, picture and words side by side. */}
      <Container className="pt-16 lg:pt-24">
        <div className="grid overflow-hidden rounded-md border border-line md:grid-cols-2">
          <div className="nacre flex items-center justify-center overflow-hidden">
            {img(earring ?? ring, 1) && (
              <span data-depth="0.1" className="block w-full mix-blend-multiply">
                <img
                  src={img(earring ?? ring, 1)!}
                  alt=""
                  loading="lazy"
                  width={700}
                  height={700}
                  className="aspect-square w-full object-contain p-10 mix-blend-multiply md:aspect-[5/4]"
                />
              </span>
            )}
          </div>
          <div className="flex flex-col justify-center bg-ink px-6 py-12 text-white md:px-12 lg:px-20">
            <p className="lux-track text-[12px] text-gold">From our pearl farms</p>
            <h2 className="mt-3 font-serif text-[28px] leading-tight lg:text-[38px]">
              We grow the pearls behind our jewellery.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/80">
              Sahyadri Pearls is rooted in pearl farming. Our team cultivates genuine pearls within living mussels, cares for
              each batch through a 2+ year development cycle, and selects the harvested pearls for our jewellery collections. From the farm to the finished piece, we remain connected
              to the story behind every pearl.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/our-farm"
                className="lux-track inline-flex min-h-11 items-center bg-gold px-8 text-ink transition-colors hover:bg-white"
              >
                Discover how we farm pearls
              </Link>
            </div>
          </div>
        </div>
      </Container>

      {signature.length > 0 && (
        <Container className="pt-16 lg:pt-24">
          <CenterHeading title="Shop by finish" sub="Every design comes in yellow, rose and white gold" />
          <FinishTabs products={signature} />
        </Container>
      )}

      {/* Our pearl farms: each farm's own logo on a white disc, linking to its page. */}
      {(h.farms?.length ?? 0) > 0 && (
        <Container className="pt-16 lg:pt-24">
          <CenterHeading title="Our pearl farms" sub="The farms our pearls come from" />
          <ul className="no-scrollbar -mx-4 flex snap-x gap-5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-wrap lg:justify-center lg:gap-x-8 lg:gap-y-10 lg:overflow-visible lg:px-0">
            {h.farms!.map((f) => (
              <li key={f.slug} className="w-[120px] shrink-0 snap-start lg:w-[148px]">
                <Link href={`/our-farm/${encodeURIComponent(f.slug)}`} className="group flex flex-col items-center text-center">
                  <span className="grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-[#fffefb] shadow-[0_10px_30px_-12px_rgb(0_0_0/0.35)] ring-1 ring-line transition-transform duration-500 group-hover:-translate-y-1">
                    {f.heroImageUrl && (
                      <img
                        src={f.heroImageUrl}
                        alt={`${f.name} logo`}
                        loading="lazy"
                        width={160}
                        height={160}
                        className={isFarmLogo(f.heroImageUrl) ? 'h-[82%] w-[82%] object-contain' : 'h-full w-full object-cover'}
                      />
                    )}
                  </span>
                  <span className="mt-3 block text-[14px] leading-snug text-ink group-hover:text-gold">{f.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      )}

      {h.newest.length > 0 && (
        <Container className="pt-16 lg:pt-24">
          <CenterHeading title="New arrivals" />
          <ProductRail products={h.newest} />
          <div className="mt-9 text-center">
            <OutlineLink href="/jewellery?sort=newest">View all</OutlineLink>
          </div>
        </Container>
      )}

      {/* Two doors: design your own, and business buying (B2B). */}
      <Container className="pt-16 lg:pt-24">
        <div className="grid gap-4 md:grid-cols-2 lg:gap-6">
          <Link
            href={cta?.data.linkUrl ?? '/customized-jewellery'}
            className="group flex flex-col justify-center rounded-md border border-white/15 bg-[linear-gradient(135deg,#0e4a55,#1d7480)] px-8 py-12 text-white lg:px-12"
          >
            <p className="lux-track text-[12px] text-gold">Made for you</p>
            <h2 className="mt-2 font-serif text-[28px] leading-tight lg:text-[34px]">
              {cta?.title ?? 'Design your own piece'}
            </h2>
            <p className="mt-2 max-w-sm text-[14px] text-white/80">
              Tell us what you have in mind. We design it with you.
            </p>
            <span className="lux-track mt-6 inline-flex min-h-11 w-fit items-center bg-gold px-8 text-ink transition-colors group-hover:bg-white">
              {cta?.data.linkLabel ?? 'Start a design'}
            </span>
          </Link>
          <Link
            href="/business"
            className="group flex flex-col justify-center rounded-md border border-ink bg-surface px-8 py-12 lg:px-12"
          >
            <p className="lux-track text-[12px] text-gold">Jewellers, resellers & corporate buyers</p>
            <h2 className="mt-2 font-serif text-[28px] leading-tight text-ink lg:text-[34px]">
              Buying in bulk? Business prices.
            </h2>
            <p className="mt-2 max-w-sm text-[14px] text-muted">
              Fixed prices from a minimum order quantity, with GST invoices in your business name.
            </p>
            <span className="lux-track mt-6 inline-flex min-h-11 w-fit items-center bg-ink px-8 text-white transition-colors group-hover:bg-gold group-hover:text-ink">
              B2B portal
            </span>
          </Link>
        </div>
      </Container>

      {h.testimonials.length > 0 && (
        <Container className="pt-16 lg:pt-24">
          <CenterHeading title="Loved by our customers" />
          <ul className="grid gap-4 md:grid-cols-3 lg:gap-6">
            {h.testimonials.slice(0, 3).map((t) => (
              <li key={t.id} className="rounded-md border border-line bg-surface p-6 text-center">
                <p aria-label={`${t.rating ?? 5} out of 5 stars`} className="text-gold">
                  {'★'.repeat(t.rating ?? 5)}
                </p>
                <blockquote className="mt-3 font-serif text-lg leading-relaxed text-ink">
                  “{t.quote}”
                </blockquote>
                <p className="mt-4 text-[13px] text-muted">
                  {t.name}
                  {t.city ? `, ${t.city}` : ''}
                </p>
              </li>
            ))}
          </ul>
        </Container>
      )}
      <div className="pt-16 lg:pt-24" />
      </Underwater>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Sahyadri Pearls',
          url: SITE_URL,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SITE_URL}/search?q={query}`,
            'query-input': 'required name=query',
          },
        }}
      />
    </>
  );
}
