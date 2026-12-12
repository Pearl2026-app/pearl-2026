'use client';
import Link from 'next/link';
import { useState } from 'react';
import { formatINR } from '@sahyadri/shared';
import type { ProductCard as Card } from '@/lib/types';
import { FinishDots } from './finish-swatches';
import { PearlImage } from './pearl-image';
import { QuickAdd } from './quick-add';

export function Price({
  p,
  className,
}: {
  p: Pick<Card, 'pricePaise' | 'priceOnRequest' | 'compareAtPaise'>;
  className?: string;
}) {
  if (p.priceOnRequest || p.pricePaise == null) return <span className={className}>Price on request</span>;
  return (
    <span className={className}>
      {formatINR(p.pricePaise, { compact: true })}
      {p.compareAtPaise && p.compareAtPaise > p.pricePaise ? (
        <s className="ml-2 text-sm text-muted">{formatINR(p.compareAtPaise, { compact: true })}</s>
      ) : null}
    </span>
  );
}

export function ProductCard({ p, priority }: { p: Card; priority?: boolean }) {
  // A design in several finishes: the swatches swap the card to that finish's own product (photo, name, price, link
  // and the product that quick add puts in the cart).
  const [finishId, setFinishId] = useState(p.id);
  const f = p.finishes?.find((x) => x.id === finishId && x.id !== p.id) ?? null;
  const slug = f?.slug ?? p.slug;
  const name = f?.label ? `${p.name.split('·')[0].trim()} · ${f.label}` : p.name;
  const price = f ? { pricePaise: f.pricePaise, priceOnRequest: f.priceOnRequest, compareAtPaise: null } : p;
  const available = f ? f.available : p.available && !p.isSold;
  const image = f?.image ? { ...f.image, alt: name } : p.images[0];
  const quickAdd = available && !price.priceOnRequest && price.pricePaise != null && !(!f && p.isSold);
  return (
    <div className="group relative">
      <Link href={`/product/${slug}`} className="flex flex-col gap-3 focus-visible:outline-offset-4">
        {/* A plain store card: the piece on ivory, a second view on hover, then the name and price. */}
        <div className="nacre relative overflow-hidden rounded-md border border-line/60 transition-shadow duration-300 group-hover:shadow-[0_14px_30px_-18px_rgb(7_14_77/0.35)]">
          <PearlImage
            key={slug}
            image={image}
            alt={image?.alt ?? name}
            priority={priority}
            className={`aspect-square w-full object-contain p-4 mix-blend-multiply transition-transform duration-500 group-hover:scale-[1.04] ${p.isSold && !f ? 'opacity-60' : ''}`}
          />
          {!f && p.images[1] && !p.isSold && (
            <PearlImage
              image={p.images[1]}
              alt=""
              className="absolute inset-0 aspect-square h-full w-full object-contain p-4 opacity-0 mix-blend-multiply transition-opacity duration-500 group-hover:opacity-100"
            />
          )}
          {p.isSold && !f && <span className="lux-track absolute top-3 left-3 text-[10px] text-ink">Sold</span>}
          {!(p.isSold && !f) && p.isExclusive && (
            <span className="lux-track absolute top-3 left-3 text-[10px] text-gold">Exclusive</span>
          )}
          {!p.isSold && !p.isExclusive && p.isUnique && (
            <span className="lux-track absolute top-3 left-3 text-[10px] text-muted">One of a kind</span>
          )}
        </div>
        <div className="flex flex-col gap-1 px-0.5">
          <h3 className="line-clamp-2 text-[13px] leading-snug text-ink lg:text-[14px]">{name}</h3>
          <Price p={price} className={`price text-[14px] font-medium ${price.priceOnRequest ? 'text-muted' : 'text-ink'}`} />
        </div>
      </Link>
      {p.finishes && p.finishes.length > 1 && (
        <div className="mt-2 px-0.5">
          <FinishDots finishes={p.finishes} selectedId={finishId} onSelect={(x) => setFinishId(x.id)} />
        </div>
      )}
      {quickAdd && (
        <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
          <QuickAdd key={f?.id ?? p.id} productId={f?.id ?? p.id} slug={slug} name={name} />
        </div>
      )}
    </div>
  );
}

export function ProductGrid({ products, priorityCount = 0, narrow = false }: { products: Card[]; priorityCount?: number; narrow?: boolean }) {
  return (
    <ul
      className={`grid grid-cols-2 gap-x-3 gap-y-8 lg:gap-x-6 lg:gap-y-12 ${narrow ? 'md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-3 lg:grid-cols-4'}`}
    >
      {products.map((p, i) => (
        <li key={p.id} data-reveal="3d" style={{ ['--reveal-delay' as string]: `${(i % 4) * 70}ms` }}>
          <ProductCard p={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
