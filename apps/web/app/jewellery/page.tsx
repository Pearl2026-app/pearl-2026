import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Catalogue, CatalogueSkeleton, type SearchParams } from '@/components/catalogue';
import { Breadcrumbs, Container, PageTitle } from '@/components/ui';
import { breadcrumbJsonLd, JsonLd, meta } from '@/lib/seo';

export const metadata = meta({ title: 'Pearl Jewellery', description: 'Necklaces, earrings, rings, bracelets, pendants and loose pearls from Sahyadri Pearls, with insured delivery across India.', path: '/jewellery' });

export default async function JewelleryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  // Old Exclusive links land on the Exclusive page (coming soon).
  if (sp.exclusive !== undefined) redirect('/exclusive');
  return (
    <Container>
      <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Jewellery' }]} />
      <PageTitle eyebrow="The collection" title="Jewellery" intro="Rings, earrings, necklaces and more, all set with genuine cultured pearls." />
      <Suspense fallback={<CatalogueSkeleton />}>
        <Catalogue searchParams={sp} fixed={{}} basePath="/jewellery" />
      </Suspense>
      <JsonLd data={breadcrumbJsonLd([{ name: 'Home', path: '/' }, { name: 'Jewellery', path: '/jewellery' }])} />
    </Container>
  );
}
