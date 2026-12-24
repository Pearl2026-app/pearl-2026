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
  const sold = p.isSold && !f;
  const tag = sold ? 'Sold' : p.isExclusive ? 'Exclusive' : p.isUnique ? 'One of a kind' : null;
  return (
    <div className="group flex h-full flex-col">
      <Link href={`/product/${slug}`} className="flex flex-col focus-visible:outline-offset-4">
        {/* The photo fills the card edge to edge (no cream frame around it); a small tag sits on the photo. */}
        <div className="relative overflow-hidden rounded-[6px] bg-[#efe7da]">
          <PearlImage
            key={slug}
            image={image}
            alt={image?.alt ?? name}
            priority={priority}
            className={`aspect-square h-full w-full object-cover transition-transform duration-700 ease-[var(--ease-calm)] group-hover:scale-[1.04] ${sold ? 'opacity-60 grayscale-[30%]' : ''}`}
          />
          {tag && (
            <span
              className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-[9.5px] font-medium uppercase tracking-[0.14em] shadow-sm backdrop-blur ${
                sold ? 'bg-ink/85 text-white' : p.isExclusive ? 'bg-[#082b34]/85 text-[#e9dcc0]' : 'bg-white/90 text-[#3b4252]'
              }`}
            >
              {tag}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1 px-0.5 pt-3">
          <h3 className="line-clamp-2 min-h-[2.5em] text-[13px] leading-[1.25] text-ink lg:text-[14px]">{name}</h3>
          <Price p={price} className={`price text-[15px] font-semibold ${price.priceOnRequest ? 'text-muted font-normal' : 'text-ink'}`} />
        </div>
      </Link>
      {p.finishes && p.finishes.length > 1 && (
        <div className="mt-2 px-0.5">
          <FinishDots finishes={p.finishes} selectedId={finishId} onSelect={(x) => setFinishId(x.id)} />
        </div>
      )}
      <div className="mt-auto pt-3">
        {quickAdd ? (
          <QuickAdd key={f?.id ?? p.id} productId={f?.id ?? p.id} slug={slug} name={name} />
        ) : (
          <Link
            href={`/product/${slug}`}
            className="lux-track flex min-h-10 w-full items-center justify-center rounded-[4px] border border-ink/25 px-3 text-[11px] text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-white"
          >
            {sold ? 'View piece' : 'View details'}
          </Link>
        )}
      </div>
    </div>
  );
}

export function ProductGrid({ products, priorityCount = 0, narrow = false }: { products: Card[]; priorityCount?: number; narrow?: boolean }) {
  return (
    <ul
      className={`grid grid-cols-2 gap-x-3 gap-y-8 lg:gap-x-6 lg:gap-y-12 ${narrow ? 'md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-3 lg:grid-cols-4'}`}
    >
      {products.map((p, i) => (
        <li key={p.id} className="h-full" data-reveal="3d" style={{ ['--reveal-delay' as string]: `${(i % 4) * 70}ms` }}>
          <ProductCard p={p} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}
