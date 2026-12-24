'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { BagIcon, CheckIcon } from './icons';
import { useSession } from './session';

/**
 * "Add to cart" straight from a product grid: a full-width button under the card. Opens the cart drawer, so the
 * shopper stays on the page they are browsing.
 */
export function QuickAdd({ productId, slug, name }: { productId: string; slug: string; name: string }) {
  const { setCartCount, openCart } = useSession();
  const [state, setState] = useState<'idle' | 'busy' | 'added'>('idle');
  return (
    <button
      type="button"
      aria-label={`Add ${name} to cart`}
      disabled={state === 'busy'}
      onClick={async () => {
        setState('busy');
        try {
          const r = await api<{ count: number }>('/cart/items', {
            method: 'POST',
            json: { productId, quantity: 1 },
          });
          setCartCount(r.count);
          setState('added');
          openCart();
          setTimeout(() => setState('idle'), 1800);
        } catch {
          // Out of stock or held by someone else: the product page explains; send the shopper there.
          setState('idle');
          location.href = `/product/${encodeURIComponent(slug)}`;
        }
      }}
      className="lux-track flex min-h-10 w-full items-center justify-center gap-2 rounded-[4px] bg-ink px-3 text-[11px] text-white transition-colors duration-300 hover:bg-gold hover:text-ink disabled:opacity-70"
    >
      {state === 'added' ? <CheckIcon width={15} height={15} /> : <BagIcon width={15} height={15} />}
      {state === 'added' ? 'Added' : state === 'busy' ? 'Adding…' : 'Add to cart'}
    </button>
  );
}
