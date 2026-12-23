import { Breadcrumbs, Container, PageTitle } from '@/components/ui';
import { JsonLd, meta } from '@/lib/seo';
import { FARMING_FAQ } from '@/lib/farming-copy';
import { get } from '@/lib/server-api';

export const metadata = meta({ title: 'FAQ', description: 'Answers about our pearls, orders, delivery and returns.', path: '/faq' });

interface Faq { id: string; question: string; answer: string; group: string | null }

export default async function FaqPage() {
  const own = (await get<Faq[]>('/content/faq', { revalidate: 300 })) ?? [];
  // The pearl-farming answers from the brand's copy pack, unless the admin already has the same question.
  const asked = new Set(own.map((f) => f.question.trim().toLowerCase()));
  const farming = FARMING_FAQ.filter((f) => !asked.has(f.question.toLowerCase())).map((f, i) => ({
    id: `farming-${i}`,
    question: f.question,
    answer: f.answer,
    group: 'Pearl farming & authenticity',
  }));
  const faqs: Faq[] = [...farming, ...own];
  const groups = [...new Set(faqs.map((f) => f.group ?? 'General'))];
  return (
    <Container className="max-w-4xl">
      <Breadcrumbs items={[{ name: 'Home', href: '/' }, { name: 'FAQ' }]} />
      <PageTitle title="Frequently asked questions" />
      {groups.map((g) => (
        <section key={g} id={g === 'Pearl farming & authenticity' ? 'pearl-farming' : undefined} className="mb-10 scroll-mt-[calc(var(--header-h)+24px)]">
          <h2 className="eyebrow mb-3">{g}</h2>
          <div className="divide-y divide-line border-y border-line">
            {faqs.filter((f) => (f.group ?? 'General') === g).map((f) => (
              <details key={f.id} className="group py-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-serif text-xl">
                  {f.question}
                  <span aria-hidden className="text-2xl text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 leading-relaxed whitespace-pre-line text-muted">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })) }} />
    </Container>
  );
}
