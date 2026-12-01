import { Suspense } from 'react';
import { Catalogue, CatalogueSkeleton, type SearchParams } from '@/components/catalogue';
import { Breadcrumbs, Container, PageTitle } from '@/components/ui';
import { breadcrumbJsonLd, JsonLd, meta } from '@/lib/seo';
import { get } from '@/lib/server-api';
import type { ProductCard } from '@/lib/types';

/** Banner picture for the Exclusive page. Put the chosen photo at public/exclusive/banner.jpg and set this to
 *  '/exclusive/banner.jpg'; until then the first exclusive piece's photo is used. */
const EXCLUSIVE_BANNER: string | null = null;

export const metadata = meta({ title: 'Pearl Jewellery', description: 'Necklaces, earrings, rings, bracelets, pendants and loose pearls from Sahyadri Pearls, with insured delivery across India.', path: '/jewellery' });

export default async function JewelleryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const exclusive = sp.exclusive === '1';
  const firstExclusive = exclusive && !EXCLUSIVE_BANNER
    ? await get<{ items: ProductCard[] }>('/catalogue/products?exclusive=true&pageSize=1', { revalidate: 300 })
    : null;
  const banner = EXCLUSIVE_BANNER ?? firstExclusive?.items[0]?.images[0]?.url ?? null;
  return (
    <Container>
      <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: exclusive ? 'Exclusive' : 'Jewellery' }]} />
      {exclusive ? (
        <div className="fade-in mb-8 grid overflow-hidden rounded-md border border-line md:grid-cols-2">
          <div className="nacre flex items-center justify-center overflow-hidden">
            {banner && (
              <img src={banner} alt="Exclusive designer pieces by Heena Patel" width={900} height={700} className="aspect-[4/3] w-full object-contain p-8 mix-blend-multiply md:aspect-[5/4]" />
            )}
          </div>
          <div className="flex flex-col justify-center bg-ink px-6 py-12 text-white md:px-12 lg:px-16">
            <p className="lux-track text-[12px] text-gold">Exclusive designer pieces</p>
            <h1 className="mt-3 font-serif text-[34px] leading-tight lg:text-[48px]">The Exclusive Collection</h1>
            <p className="font-sub mt-3 text-[20px] text-gold lg:text-[24px]">by Heena Patel</p>
            <span aria-hidden className="mt-5 block h-px w-14 bg-gold" />
          </div>
        </div>
      ) : (
        <PageTitle eyebrow="The collection" title="Jewellery" intro="Rings, earrings, necklaces and more, all in pearl." />
      )}
      <Suspense fallback={<CatalogueSkeleton />}>
        <Catalogue searchParams={sp} fixed={{}} basePath="/jewellery" />
      </Suspense>
      <JsonLd data={breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Jewellery', path: '/jewellery' }])} />
    </Container>
  );
}
