import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BuyActions, WishlistButton } from '@/components/buy-box';
import { Gallery } from '@/components/gallery';
import { DeliveryCheck, RecentlyViewed, ShareButton, SizeGuide } from '@/components/product-extras';
import { IconFor } from '@/components/icons';
import { Price, ProductGrid } from '@/components/product-card';
import { Breadcrumbs, Container, SectionHeading } from '@/components/ui';
import { sizeGuideKind, SPEC_GUIDE_ANCHOR } from '@/lib/guides';
import { breadcrumbJsonLd, JsonLd, meta, productDescription, productJsonLd } from '@/lib/seo';
import { cityFromCookie, get, pinFromCookie, getSite } from '@/lib/server-api';
import type { ProductDetail } from '@/lib/types';
import { isFarmLogo } from '@/lib/farm-image';

async function load(slug: string) {
  const [city, pin] = await Promise.all([cityFromCookie(), pinFromCookie()]);
  const where = new URLSearchParams();
  if (city) where.set('city', city);
  if (pin) where.set('pin', pin);
  const qs = where.toString();
  return get<ProductDetail>(`/catalogue/products/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`, {
    revalidate: 30,
  });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = await load(slug);
  if (!p) return {};
  return meta({
    title: p.seoTitle ?? `${p.name}${p.farm ? ` · ${p.farm.name}` : ''}`,
    description: p.seoDescription ?? productDescription(p),
    path: `/product/${p.slug}`,
    image: p.images[0]?.variants?.['1200'] ?? p.images[0]?.url,
  });
}

/** One fold of the product details. Native <details>, so it works without JavaScript. */
function Fold({
  title,
  children,
  open,
  id,
}: {
  title: string;
  children: React.ReactNode;
  open?: boolean;
  id?: string;
}) {
  return (
    <details id={id} open={open} className="group/fold border-b border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between text-[15px] font-medium [&::-webkit-details-marker]:hidden">
        {title}
        <span
          aria-hidden
          className="text-xl leading-none font-light text-muted transition-transform duration-300 group-open/fold:rotate-45"
        >
          +
        </span>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span aria-label={`${value} out of 5`} className="text-gold">
      {'★'.repeat(Math.round(value))}
      <span className="text-line">{'★'.repeat(5 - Math.round(value))}</span>
    </span>
  );
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [p, site] = await Promise.all([load(slug), getSite()]);
  if (!p) notFound();
  const spec: Array<[string, string | number | null]> = [
    ['Pearls', p.pearlCount != null ? `${p.pearlCount} ${p.pearlCount === 1 ? 'pearl' : 'pearls'}` : null],
    ['Pearl size', p.sizeMm != null ? `${p.sizeMm} mm` : null],
    ['Pearl weight (carat)', p.caratWeight != null ? `${p.caratWeight.toFixed(2)} ct` : null],
    ['Shape', p.shape],
    ['Colour', p.colour],
    ['Metal', p.metal],
    ['Ring size', p.sizes?.length === 1 ? p.sizes[0].label : null],
    ['Side stones', p.stoneDetail ?? null],
    ['Metal weight (net)', p.netWeight != null ? `${p.netWeight} g` : null],
    ['Total weight (gross)', p.grossWeight != null ? `${p.grossWeight} g` : null],
    ['Design', p.designCode ?? null],
    ['Origin', p.farm ? `${p.farm.name}, ${p.farm.location}` : null],
    ['Certification', p.certification],
    ['SR code', p.sku],
  ];
  // Price breakup as on the stock register: jewellery value + 3% GST = grand total (the price shown).
  const total = !p.priceOnRequest && p.pricePaise ? p.pricePaise / 100 : null;
  const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const breakup: Array<[string, string]> = total
    ? [
        ['Jewellery value', inr(total / 1.03)],
        ['GST (3%)', inr(total - total / 1.03)],
        ['Total price', inr(total)],
      ]
    : [];
  return (
    <Container className="pb-28 lg:pb-0">
      <Breadcrumbs
        items={[
          { name: 'Home', href: '/' },
          { name: 'Jewellery', href: '/jewellery' },
          { name: p.category.name, href: `/jewellery/${p.category.slug}` },
          { name: p.name },
        ]}
      />
      <div className="grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        <Gallery images={p.images} video={p.videoUrl} name={p.name} />
        <div className="flex flex-col gap-6 lg:sticky lg:top-36 lg:self-start">
          <div>
            {p.collection && (
              <Link href={`/collections/${p.collection.slug}`} className="eyebrow hover:text-accent">
                {/collection/i.test(p.collection.name) ? p.collection.name : `${p.collection.name} collection`}
              </Link>
            )}
            {p.isExclusive && (
              <span className="lux-track mt-3 block w-fit border border-gold px-3 py-1 text-[11px] text-gold">Exclusive designer piece</span>
            )}
            <h1 className="mt-2 font-serif text-[28px] leading-tight lg:text-[36px]">{p.name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted">
              {p.rating.count > 0 && (
                <a href="#reviews" className="flex items-center gap-1 hover:text-accent">
                  <Stars value={p.rating.average ?? 0} /> {p.rating.average} ({p.rating.count})
                </a>
              )}
            </p>
          </div>
          <div>
            <p className="flex items-baseline gap-3">
              <Price
                p={p}
                className={`font-serif text-[34px] leading-none ${p.priceOnRequest ? 'italic text-muted' : ''}`}
              />
              {!p.priceOnRequest && <span className="text-xs text-muted">incl. GST</span>}
            </p>
            {/* The facts a shopper compares first, at a glance. */}
            <ul className="mt-5 flex flex-wrap gap-2 text-[13px]">
              {[
                p.caratWeight ? `${p.caratWeight} ct` : null,
                p.shape,
                p.colour ? `${p.colour} pearls` : null,
                p.metal,
              ]
                .filter(Boolean)
                .map((f) => (
                  <li key={f} className="rounded-full border border-line bg-surface px-3 py-1.5">
                    {f}
                  </li>
                ))}
            </ul>
            {p.isSold && (
              <p className="mt-3 inline-block rounded-full bg-ink px-3 py-1 text-xs text-white">Sold</p>
            )}
            {p.reserved && (
              <p className="mt-3 text-sm text-warning">
                Someone is checking out this one-of-a-kind piece right now. It may be available again in 15
                minutes.
              </p>
            )}
            {!p.availableInCity && (
              <p className="mt-3 text-sm text-warning">
                Not delivered in your selected city. Enquire and we will try to help.
              </p>
            )}
            {p.isUnique && !p.isSold && (
              <p className="mt-3 text-sm text-muted">One of a kind: there is only this piece.</p>
            )}
          </div>
          {/* Trust next to the price and buttons (SPEC Part 11), as up to three short marks. Each one comes from this
              piece's own data or the store's settings: the farm and certificate only when recorded, never as a claim. */}
          {(() => {
            const marks: Array<{ icon: string; node: React.ReactNode }> = [];
            if (p.farm)
              marks.push({
                icon: 'farm',
                node: (
                  <Link href={`/our-farm/${p.farm.slug}`} className="underline-offset-4 hover:underline">
                    From {p.farm.name.replace(/ Farm$/, '')}
                  </Link>
                ),
              });
            if (p.certificateCode)
              marks.push({
                icon: 'certificate',
                node: (
                  <Link href={`/verify/${encodeURIComponent(p.certificateCode)}`} className="underline-offset-4 hover:underline">
                    Certified
                  </Link>
                ),
              });
            marks.push({ icon: 'truck', node: <span>Insured delivery</span> });
            const sf = site?.storefront;
            if (sf?.deliveryMinDays && sf.deliveryMaxDays)
              marks.push({ icon: 'clock', node: <span>Ships in {sf.deliveryMinDays}–{sf.deliveryMaxDays} days</span> });
            if (site?.returns.windowDays)
              marks.push({ icon: 'return', node: <span>{site.returns.windowDays}-day returns</span> });
            const shown = marks.slice(0, 3);
            return (
              <ul className={`grid border-y border-line py-5 text-center text-[13px] ${shown.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {shown.map((m, k) => (
                  <li key={k} className={`flex flex-col items-center gap-2 px-1 ${k > 0 ? 'border-l border-line' : ''}`}>
                    <IconFor name={m.icon} className="text-gold" />
                    {m.node}
                  </li>
                ))}
              </ul>
            );
          })()}
          {sizeGuideKind(p.category.slug) && (
            <div className="-mb-2 flex items-center justify-between text-sm">
              <span className="text-muted">
                {sizeGuideKind(p.category.slug) === 'ring'
                  ? 'Not sure of your size?'
                  : 'Which length suits you?'}
              </span>
              <SizeGuide kind={sizeGuideKind(p.category.slug)!} />
            </div>
          )}
          <BuyActions p={p} />
          <div className="flex flex-wrap items-center gap-x-6">
            <WishlistButton productId={p.id} />
            <ShareButton name={p.name} />
            {site?.storefront.consultationsEnabled && (
              <Link
                href={`/book-consultation?product=${encodeURIComponent(p.slug)}`}
                className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-accent"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  aria-hidden="true"
                >
                  <rect x="3" y="6" width="13" height="12" rx="1" />
                  <path d="m16 10 5-3v10l-5-3" />
                </svg>
                See it on a video call
              </Link>
            )}
          </div>
          {!p.isSold && !p.priceOnRequest && <DeliveryCheck />}
          {/* Product details open first (weights, carat, metal, sizes, price breakup); the rest folded. */}
          <div className="border-t border-line">
            <Fold title="Product details" id="spec" open>
              <dl className="grid grid-cols-[auto_1fr] text-sm [&>div>dd]:pl-6 [&>div>dd]:border-b [&>div>dd]:border-line/70 [&>div>dd]:py-2.5 [&>div>dt]:border-b [&>div>dt]:border-line/70 [&>div>dt]:py-2.5">
                {spec
                  .filter(([, v]) => v != null && v !== '')
                  .map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted">
                        {SPEC_GUIDE_ANCHOR[k] ? (
                          <Link
                            href={`/pearl-guide#${SPEC_GUIDE_ANCHOR[k]}`}
                            className="underline decoration-dotted underline-offset-4 hover:text-accent"
                            title={`What does ${k.toLowerCase()} mean?`}
                          >
                            {k}
                          </Link>
                        ) : (
                          k
                        )}
                      </dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                {p.certificateNumber && (
                  <div className="contents">
                    <dt className="text-muted">Certificate no.</dt>
                    <dd>
                      {p.certificateNumber}{' '}
                      <Link href={`/verify/${encodeURIComponent(p.certificateNumber)}`} className="text-accent underline underline-offset-4">
                        Verify
                      </Link>
                      {p.certificateUrl && (
                        <>
                          {' · '}
                          <a href={p.certificateUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-4">
                            View certificate
                          </a>
                        </>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
              {breakup.length > 0 && (
                <>
                  <p className="eyebrow mt-6 mb-1">Price breakup</p>
                  <dl className="grid grid-cols-[auto_1fr] text-sm">
                    {breakup.map(([k, v], n) => (
                      <div key={k} className="contents">
                        <dt className={`border-b border-line/70 py-2.5 ${n === breakup.length - 1 ? 'font-semibold text-ink' : 'text-muted'}`}>{k}</dt>
                        <dd className={`border-b border-line/70 py-2.5 pl-6 ${n === breakup.length - 1 ? 'font-semibold' : ''}`}>{v}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
            </Fold>
            {p.description && (
              <Fold title="About this piece">
                <p className="leading-relaxed text-ink/90">{p.description}</p>
              </Fold>
            )}
            {/* The pearl's origin, in the words the brand uses for every piece (website copy pack, 05). */}
            <Fold title="From our pearl farms">
              <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 text-sm">
                {[
                  ['Pearl origin', 'Cultivated by Sahyadri pearl farmers'],
                  ['Pearl type', 'Genuine cultured pearl (mussel-grown)'],
                  ['Cultivation method', 'Mother-of-Pearl nucleus, as per our cultivation SOP'],
                  ['Cultivation period', '2+ years, subject to the batch'],
                ].map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </Fold>
            <Fold title="Delivery and returns">
              <ul className="grid gap-2 text-sm text-ink/90">
                <li>{site?.delivery.promise ?? 'Insured, tracked delivery.'}</li>
                {site && site.returns.windowDays > 0 && (
                  <li>Easy returns within {site.returns.windowDays} days of delivery.</li>
                )}
                {site?.storefront.giftWrapEnabled && <li>Free gift packing with a message card.</li>}
              </ul>
            </Fold>
          </div>
        </div>
      </div>

      {p.farm && (
        <section className="mt-20 grid items-center gap-8 bg-surface-muted p-6 lg:grid-cols-2 lg:gap-14 lg:p-12">
          {p.farm.heroImageUrl && (
            <img
              src={p.farm.heroImageUrl}
              alt={p.farm.name}
              loading="lazy"
              width={1600}
              height={900}
              className={isFarmLogo(p.farm.heroImageUrl) ? 'aspect-[16/10] w-full bg-white object-contain p-10' : 'aspect-[16/10] w-full object-cover'}
            />
          )}
          <div>
            <p className="eyebrow mb-2">The farm</p>
            <h2 className="font-serif text-3xl lg:text-4xl">{p.farm.name}</h2>
            <p className="mt-4 leading-relaxed text-muted">{p.farm.summary ?? p.farm.story?.slice(0, 320)}</p>
            <Link
              href={`/our-farm/${p.farm.slug}`}
              className="mt-6 inline-flex min-h-11 items-center text-accent underline underline-offset-4"
            >
              Read the farm’s story
            </Link>
          </div>
        </section>
      )}

      <section id="reviews" className="mt-20" aria-label="Reviews">
        <SectionHeading title="Reviews" />
        {p.reviews.length === 0 ? (
          <p className="text-muted">
            No reviews yet. Customers are invited to review after their piece is delivered.
          </p>
        ) : (
          <ul className="grid gap-8 md:grid-cols-2">
            {p.reviews.map((r) => (
              <li key={r.id} className="border-t border-line pt-5">
                <Stars value={r.rating} />
                {r.title && <p className="mt-2 font-medium">{r.title}</p>}
                {r.body && <p className="mt-1 text-sm leading-relaxed text-ink/90">{r.body}</p>}
                <p className="mt-2 text-xs text-muted">
                  {r.name} ·{' '}
                  {new Date(r.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {p.related.length > 0 && (
        <section className="mt-20">
          <SectionHeading eyebrow="You may also like" title="Related pieces" />
          <ProductGrid products={p.related.slice(0, 4)} />
        </section>
      )}
      <RecentlyViewed p={p} />
      <JsonLd data={productJsonLd(p)} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Jewellery', path: '/jewellery' },
          { name: p.category.name, path: `/jewellery/${p.category.slug}` },
          { name: p.name, path: `/product/${p.slug}` },
        ])}
      />
    </Container>
  );
}
