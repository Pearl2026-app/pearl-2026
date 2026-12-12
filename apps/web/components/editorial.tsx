// Editorial layout: one picture with its heading and text, held in place on the left while the pieces beside it
// scroll past. On phones the picture and text sit above the pieces.
import type { ReactNode } from 'react';

export function StickyEditorial({
  image,
  imageAlt,
  eyebrow,
  title,
  byline,
  text,
  action,
  children,
  as: Heading = 'h2',
}: {
  image: string | null;
  imageAlt: string;
  eyebrow: string;
  title: string;
  byline?: string;
  text?: string;
  action?: ReactNode;
  children: ReactNode;
  as?: 'h1' | 'h2';
}) {
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <div className="lg:sticky lg:top-[calc(var(--header-h)+24px)] lg:self-start">
        <div className="overflow-hidden rounded-md border border-line">
          <div className="nacre flex items-center justify-center">
            {image && (
              <img src={image} alt={imageAlt} width={900} height={1000} className="aspect-[4/5] w-full object-contain p-8 mix-blend-multiply lg:max-h-[52vh]" />
            )}
          </div>
          <div className="bg-ink px-6 py-7 text-white lg:px-8">
            <p className="lux-track text-[12px] text-gold">{eyebrow}</p>
            <Heading className="mt-2 font-serif text-[30px] leading-tight lg:text-[40px]">{title}</Heading>
            {byline && <p className="font-sub mt-2 text-[19px] text-gold lg:text-[22px]">{byline}</p>}
            <span aria-hidden className="mt-4 block h-px w-14 bg-gold" />
            {text && <p className="mt-4 max-w-md text-[14px] leading-relaxed text-white/80">{text}</p>}
            {action && <div className="mt-6">{action}</div>}
          </div>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
