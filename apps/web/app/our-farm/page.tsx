import Link from 'next/link';
import { Breadcrumbs, Container, PageTitle } from '@/components/ui';
import { FARMING_STEPS } from '@/lib/farming-copy';
import { meta } from '@/lib/seo';
import { cityFromCookie, get, pinFromCookie } from '@/lib/server-api';
import { isFarmLogo } from '@/lib/farm-image';

export const metadata = meta({ title: 'Our Farms', description: 'Where our pearls grow: farms in the Sahyadri hills and on the Konkan coast.', path: '/our-farm' });

interface Farm { id: string; name: string; slug: string; location: string; summary: string | null; heroImageUrl: string | null; _count: { products: number } }

export default async function FarmsPage() {
  // Counts follow the shopper's city and PIN code, like the catalogue.
  const [city, pin] = await Promise.all([cityFromCookie(), pinFromCookie()]);
  const where = new URLSearchParams({ ...(city ? { city } : {}), ...(pin ? { pin } : {}) }).toString();
  const farms = (await get<Farm[]>(`/catalogue/farms${where ? `?${where}` : ''}`, { revalidate: 300 })) ?? [];
  return (
    <Container>
      <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'Our Farm' }]} />
      <PageTitle
        eyebrow="Our pearl farming"
        title="A pearl takes time. We grow it with patience."
        intro="We are pearl farmers. Our pearls are cultivated within living mussels through a carefully managed process, over a cultivation cycle of 2+ years, then harvested, assessed and selected for jewellery."
      />
      <ol id="process" className="mb-10 grid scroll-mt-[calc(var(--header-h)+24px)] gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
        {FARMING_STEPS.map((s, i) => (
          <li key={s.title} className="bg-bg p-6 lg:p-8">
            <p className="lux-track text-[12px] text-gold">{String(i + 1).padStart(2, '0')}</p>
            <h2 className="mt-2 font-serif text-2xl">{s.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{s.text}</p>
          </li>
        ))}
      </ol>
      {/* Copy pack 03, "The time behind the pearl", and a way on to the jewellery. */}
      <div className="mb-16 flex flex-col gap-6 rounded-md bg-ink px-6 py-10 text-white md:flex-row md:items-center md:justify-between md:px-12">
        <div className="max-w-2xl">
          <p className="lux-track text-[12px] text-gold">The time behind the pearl</p>
          <p className="mt-3 font-serif text-[26px] leading-snug lg:text-[32px]">Two years in the making. A story worth wearing.</p>
          <p className="mt-3 text-[15px] leading-relaxed text-white/80">
            Our pearl cultivation cycle is 2+ years. Selected pearls are matched with suitable designs and brought into our
            jewellery collections.
          </p>
        </div>
        <Link
          href="/collections/signature"
          className="lux-track inline-flex min-h-12 shrink-0 items-center justify-center bg-gold px-8 text-ink transition-colors hover:bg-white"
        >
          Explore the collection
        </Link>
      </div>
      <h2 className="mb-6 font-serif text-3xl">Our farms</h2>
      <ul className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
        {farms.map((f) => (
          <li key={f.id}>
            <Link href={`/our-farm/${f.slug}`} className="group block">
              <div className={`overflow-hidden ${isFarmLogo(f.heroImageUrl) ? 'relative aspect-[4/3] bg-white ring-1 ring-line' : 'bg-surface-muted'}`}>
                {f.heroImageUrl &&
                  (isFarmLogo(f.heroImageUrl) ? (
                    <img src={f.heroImageUrl} alt={`${f.name} logo`} loading="lazy" width={640} height={640} className="absolute inset-[14%] h-[72%] w-[72%] object-contain transition-transform duration-700 group-hover:scale-105" />
                  ) : (
                    <img src={f.heroImageUrl} alt="" loading="lazy" width={1600} height={900} className="img-zoom aspect-[16/10] w-full object-cover" />
                  ))}
              </div>
              <p className="eyebrow mt-5">{f.location}</p>
              <h2 className="mt-1 font-serif text-2xl group-hover:text-accent">{f.name}</h2>
              <p className="mt-2 text-muted">{f.summary}</p>
              {f._count.products > 0 && <p className="mt-3 text-sm text-accent underline underline-offset-4">{f._count.products} pieces from this farm</p>}
            </Link>
          </li>
        ))}
      </ul>
    </Container>
  );
}
