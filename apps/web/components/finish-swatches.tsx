'use client';
// Finish choice for a design that comes in yellow, rose and white gold. Each finish is its own product (its own
// photo, price, stock and SKU), so choosing one switches to that product: on a product page by opening it in place,
// on a card by swapping the card to it.
import Link from 'next/link';
import type { FinishOption } from '@/lib/types';

export const finishTone = (label: string | null) => {
  const l = (label ?? '').toLowerCase();
  if (l.includes('rose')) return 'linear-gradient(135deg,#f3c3b0,#c98670)';
  if (l.includes('white')) return 'linear-gradient(135deg,#ffffff,#c9ccd1)';
  return 'linear-gradient(135deg,#f6dc8e,#c9a04a)';
};

/** Short name for a finish button: "Yellow Gold" → "Yellow". */
export const finishShort = (label: string | null) => (label ?? '').replace(/\s*gold\s*$/i, '').trim() || label || 'Finish';

/** Product page: the finishes as links to each finish's own product, the current one marked. */
export function FinishPicker({ finishes, currentId }: { finishes: FinishOption[]; currentId: string }) {
  const current = finishes.find((f) => f.id === currentId);
  return (
    <fieldset className="border border-line p-3">
      <legend className="px-1 text-sm">
        Finish {current?.label && <span className="text-muted">· {current.label}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {finishes.map((f) => {
          const on = f.id === currentId;
          return (
            <Link
              key={f.id}
              href={`/product/${f.slug}`}
              replace
              scroll={false}
              aria-current={on ? 'true' : undefined}
              aria-label={`${f.label ?? 'Finish'}${f.available ? '' : ' (unavailable)'}`}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm transition-colors ${
                on ? 'border-accent bg-accent text-white' : 'border-line bg-surface hover:border-ink'
              } ${f.available ? '' : 'opacity-50'}`}
            >
              <span aria-hidden className="h-4 w-4 rounded-full border border-black/10" style={{ background: finishTone(f.label) }} />
              {finishShort(f.label)}
            </Link>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Card: small round swatches; the parent card swaps to the chosen finish. */
export function FinishDots({
  finishes,
  selectedId,
  onSelect,
}: {
  finishes: FinishOption[];
  selectedId: string;
  onSelect: (f: FinishOption) => void;
}) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Finish">
      {finishes.map((f) => {
        const on = f.id === selectedId;
        return (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelect(f)}
            aria-pressed={on}
            aria-label={f.label ?? 'Finish'}
            title={f.label ?? undefined}
            className={`grid h-6 w-6 place-items-center rounded-full transition-shadow ${on ? 'ring-1 ring-ink ring-offset-1 ring-offset-transparent' : ''}`}
          >
            <span className="h-4 w-4 rounded-full border border-black/15" style={{ background: finishTone(f.label) }} />
          </button>
        );
      })}
    </div>
  );
}
