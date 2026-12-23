import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { Catalogue, CatalogueSkeleton, type SearchParams } from '@/components/catalogue';
import { Breadcrumbs, Container, PageTitle } from '@/components/ui';
import { breadcrumbJsonLd, JsonLd, meta } from '@/lib/seo';

export const metadata = meta({ title: 'Pearl Jewellery', description: 'Necklaces, earrings, rings, bracelets, pendants and loose pearls from Sahyadri Pearls, with insured delivery across India.', path: '/jewellery' });

export default async function JewelleryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  // The Exclusive page is retired: its old links land on the full collection (the pieces stay in it).
  if (sp.exclusive !== undefined) {
    const rest = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (k !== 'exclusive' && typeof v === 'string') rest.set(k, v);
    redirect(rest.size ? `/jewellery?${rest}` : '/jewellery');
  }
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
