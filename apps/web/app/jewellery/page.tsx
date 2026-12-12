import { Suspense } from 'react';
import { Catalogue, CatalogueSkeleton, type SearchParams } from '@/components/catalogue';
import { StickyEditorial } from '@/components/editorial';
import { CategoryShellRow } from '@/components/category-shells';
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
        <StickyEditorial
          as="h1"
          image={banner}
          imageAlt="Exclusive designer pieces by Heena Patel"
          eyebrow="Exclusive designer pieces"
          title="The Exclusive Collection"
          byline="by Heena Patel"
          text="Designer pieces made in small numbers, each set with a genuine pearl cultivated by Sahyadri pearl farmers."
        >
          <Suspense fallback={<CatalogueSkeleton />}>
            <Catalogue searchParams={sp} fixed={{ exclusive: 'true' }} basePath="/jewellery" editorial />
          </Suspense>
        </StickyEditorial>
      ) : (
        <>
          <PageTitle eyebrow="The collection" title="Jewellery" intro="Rings, earrings, necklaces and more, all in pearl." />
          <CategoryShellRow />
          <Suspense fallback={<CatalogueSkeleton />}>
            <Catalogue searchParams={sp} fixed={{}} basePath="/jewellery" />
          </Suspense>
        </>
      )}
      <JsonLd data={breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Jewellery', path: '/jewellery' }])} />
    </Container>
  );
}
