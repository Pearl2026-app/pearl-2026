import { Breadcrumbs, ButtonLink, Container, PageTitle } from '@/components/ui';
import { meta } from '@/lib/seo';
import { get } from '@/lib/server-api';
import type { Site } from '@/lib/types';
import { FRANCHISE_PARTNERS } from '@/lib/company';

export const metadata = meta({ title: 'Visit us', description: 'Our stores, addresses and opening hours. Book a visit with a pearl adviser.', path: '/visit-us' });

export default async function VisitUsPage() {
  const site = await get<Site>('/site', { revalidate: 300 });
  const stores = site?.stores ?? [];
  const cities = [...new Set(stores.map((s) => s.city.name))];
  return (
    <Container>
      <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Visit us' }]} />
      <PageTitle eyebrow="Stores" title="Visit us" intro="See and try our pearls in person. Book ahead and an adviser will have pieces ready for you." />
      {stores.length === 0 ? (
        <>
          <section className="mb-12" aria-labelledby="partners">
            <h2 id="partners" className="eyebrow mb-4">Our franchise partners</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FRANCHISE_PARTNERS.map((f) => (
                <li key={f.name} className="flex flex-col gap-1 border border-line bg-surface p-5">
                  <p className="font-serif text-2xl">{f.name}</p>
                  <p className="text-sm text-muted">{f.place}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-muted">Store addresses and timings are being added. Message us on WhatsApp and we will connect you with the partner nearest to you.</p>
          </section>
          {site?.store?.address && (
            <section className="mb-12 flex flex-col items-start gap-3 bg-surface-muted p-6 lg:p-10" aria-labelledby="office">
              <h2 id="office" className="eyebrow">Registered office</h2>
              <address className="font-serif text-xl not-italic">{site.store.address}</address>
              <p className="text-sm">
                <a href={`tel:${site.store.phone}`} className="text-accent underline underline-offset-2">{site.store.phone}</a>
                {' · '}
                <a href={`mailto:${site.store.email}`} className="text-accent underline underline-offset-2">{site.store.email}</a>
              </p>
              <ButtonLink href="/book-consultation">Book a video call</ButtonLink>
            </section>
          )}
        </>
      ) : (
        cities.map((city) => (
          <section key={city} className="mb-12" aria-labelledby={`c-${city}`}>
            <h2 id={`c-${city}`} className="eyebrow mb-4">{city}</h2>
            <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {stores.filter((s) => s.city.name === city).map((s) => (
                <li key={s.id} className="flex flex-col gap-2 border border-line bg-surface p-5">
                  <p className="font-serif text-2xl">{s.name}</p>
                  <address className="text-sm not-italic">{s.address}</address>
                  {s.openingHours && <p className="text-sm text-muted">Open {s.openingHours}</p>}
                  <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <a href={`tel:${s.phone}`} className="text-accent underline underline-offset-2">Call</a>
                    {s.mapUrl && <a href={s.mapUrl} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">Directions</a>}
                    <a href={`/book-consultation`} className="text-accent underline underline-offset-2">Book a visit</a>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </Container>
  );
}
