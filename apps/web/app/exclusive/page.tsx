import Link from 'next/link';
import { Container } from '@/components/ui';
import { NewsletterForm } from '@/components/newsletter';
import { meta } from '@/lib/seo';

export const metadata = meta({
  title: 'Exclusive collection · coming soon',
  description: 'One-of-a-kind designer pearl pieces from Sahyadri Pearls. Coming soon: join the Sahyadri circle to see them first.',
  path: '/exclusive',
});

/** The Exclusive collection is being prepared (client, 24 Dec): a coming-soon page with a way to hear first. */
export default function ExclusivePage() {
  return (
    <Container>
      <section className="mx-auto flex min-h-[70svh] max-w-2xl flex-col items-center justify-center py-20 text-center">
        <p className="lux-track text-[12px] text-gold">The Exclusive collection</p>
        <h1 className="mt-4 font-serif text-[34px] leading-tight text-ink lg:text-[48px]">Coming soon</h1>
        <span aria-hidden className="mt-6 block h-px w-16 bg-gold" />
        <p className="mt-6 text-[16px] leading-relaxed text-ink/80">
          One-of-a-kind designer pieces, each built around a pearl from our own farms. We are finishing them now. Join the
          Sahyadri circle and you will see them before anyone else.
        </p>
        <div className="mt-8 w-full max-w-md text-left">
          <NewsletterForm />
        </div>
        <Link
          href="/jewellery"
          className="lux-track mt-10 inline-flex min-h-12 items-center bg-gold px-9 text-[#082b34] transition-colors hover:bg-ink hover:text-white"
        >
          Explore the collection
        </Link>
      </section>
    </Container>
  );
}
