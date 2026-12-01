'use client';
// Home page (1 Dec): the oyster holds its place while the collection scrolls past it. The section pins for a
// screen's worth of scrolling; as the visitor scrolls, the shell opens to show its pearl and the pieces slide
// sideways beside it. Reduced motion (or no JS) gets a plain swipeable row instead.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { ProductCard as Card } from '@/lib/types';
import { ProductCard } from './product-card';

function Shell({ open }: { open: number }) {
  // open: 0 (closed) → 1 (fully open). The lid tips back on its hinge; the pearl glows as it is revealed.
  const lid = open * 34;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[420px]" aria-hidden>
      <div
        className="absolute inset-x-[12%] bottom-[14%] h-[10%] rounded-[50%] bg-ink/15 blur-xl"
        style={{ transform: `scaleX(${0.8 + open * 0.2})` }}
      />
      {/* Bottom shell */}
      <svg viewBox="0 -50 400 400" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="oy-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f3dc9b" />
            <stop offset="0.45" stopColor="#c99b45" />
            <stop offset="1" stopColor="#8a6424" />
          </linearGradient>
          <radialGradient id="oy-inner" cx="50%" cy="35%" r="70%">
            <stop offset="0" stopColor="#fffaf0" />
            <stop offset="0.6" stopColor="#efe2c4" />
            <stop offset="1" stopColor="#d2b77c" />
          </radialGradient>
          <radialGradient id="oy-pearl" cx="38%" cy="34%" r="70%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.55" stopColor="#f4efe6" />
            <stop offset="1" stopColor="#c9c2b8" />
          </radialGradient>
        </defs>
        <path d="M60 230 Q200 360 340 230 Q200 214 60 230 Z" fill="url(#oy-gold)" />
        <path d="M78 228 Q200 330 322 228 Q200 250 78 228 Z" fill="url(#oy-inner)" />
        {[...Array(9)].map((_, k) => {
          const x = 90 + k * 27.5;
          return <path key={k} d={`M200 292 Q${(x + 200) / 2} 262 ${x} 238`} fill="none" stroke="#8a6424" strokeOpacity="0.3" strokeWidth="2" />;
        })}
        <circle cx="200" cy="236" r={42 + open * 70} fill="#fff6df" opacity={open * 0.35} style={{ filter: 'blur(14px)' }} />
        <circle cx="200" cy="226" r="30" fill="url(#oy-pearl)" />
        <circle cx="190" cy="216" r="7" fill="#fff" opacity={0.3 + open * 0.6} />
      </svg>
      {/* Lid */}
      <div
        className="absolute inset-0 will-change-transform"
        style={{ transformOrigin: '15% 69.5%', transform: `rotate(${-lid}deg)` }}
      >
        <svg viewBox="0 -50 400 400" className="h-full w-full">
          <path d="M60 228 Q70 80 200 70 Q330 80 340 228 Q200 250 60 228 Z" fill="url(#oy-gold)" />
          {[...Array(11)].map((_, k) => {
            const x = 72 + k * 25.6;
            return <path key={k} d={`M200 92 Q${(x + 200) / 2} 150 ${x} 226`} fill="none" stroke="#8a6424" strokeOpacity="0.4" strokeWidth="3" />;
          })}
          <path d="M60 228 Q70 80 200 70 Q330 80 340 228" fill="none" stroke="#f6e3a8" strokeOpacity="0.7" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}

export function OysterShowcase({ products, href, title, sub }: { products: Card[]; href: string; title: string; sub?: string }) {
  const root = useRef<HTMLElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setStill(true);
      setOpen(1);
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = root.current;
      if (!el || !track.current || !viewport.current) return;
      const r = el.getBoundingClientRect();
      const run = Math.max(1, el.offsetHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / run));
      // The first fifth of the scroll opens the shell; the rest moves the pieces.
      setOpen(Math.min(1, p / 0.2));
      const slide = Math.max(0, (p - 0.12) / 0.88);
      const max = Math.max(0, track.current.scrollWidth - viewport.current.clientWidth);
      track.current.style.transform = `translate3d(${(-slide * max).toFixed(1)}px,0,0)`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Scroll length grows with the number of pieces, so each one gets a moment.
  const height = still ? undefined : `${100 + Math.max(4, products.length) * 22}vh`;

  return (
    <section ref={root} className="relative" style={{ height }} aria-label={title}>
      <div className={still ? '' : 'sticky top-[64px] flex h-[calc(100vh-64px)] items-center lg:top-[124px] lg:h-[calc(100vh-124px)]'}>
        <div className="mx-auto grid w-full max-w-7xl items-center gap-6 px-4 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:px-8">
          <div className="text-center lg:text-left">
            <div className="mx-auto w-[46%] max-w-[260px] lg:w-full lg:max-w-[380px]">
              <Shell open={open} />
            </div>
            <h2 className="mt-2 font-serif text-[28px] leading-tight text-ink lg:mt-4 lg:text-[40px]">{title}</h2>
            {sub && <p className="font-sub mt-2 text-[16px] text-muted lg:text-[18px]">{sub}</p>}
            <Link
              href={href}
              className="lux-track mt-5 hidden min-h-11 items-center border border-ink px-8 text-ink transition-colors hover:bg-ink hover:text-white lg:inline-flex"
            >
              Discover more
            </Link>
          </div>
          <div ref={viewport} className={still ? 'no-scrollbar overflow-x-auto' : 'overflow-hidden'}>
            <ul ref={track} className="flex gap-4 will-change-transform lg:gap-6">
              {products.map((p, k) => (
                <li key={p.id} className="w-[62%] shrink-0 sm:w-[40%] lg:w-[calc((100%-3rem)/3)]">
                  <ProductCard p={p} priority={k < 2} />
                </li>
              ))}
            </ul>
            <div className="mt-6 text-center lg:hidden">
              <Link href={href} className="lux-track inline-flex min-h-11 items-center border border-ink px-8 text-ink">
                Discover more
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
