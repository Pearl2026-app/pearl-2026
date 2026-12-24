'use client';
// The journey of a pearl (Dec 2026): a pinned 3D film from a single pearl in dark water, to its nacre up close,
// to bands of light that draw out into a gold chain, and the finished pendant under studio light.
import Link from 'next/link';
import { useCallback, useRef } from 'react';
import { FRAMES_V } from '../nacre-hero';
import { smooth, useCinematic, windowed } from './use-cinematic';

const BEATS: Array<{ at: [number, number]; eyebrow: string; line: string }> = [
  { at: [0.0, 0.17], eyebrow: 'The journey of a pearl', line: 'It begins inside a living mussel.' },
  { at: [0.22, 0.37], eyebrow: 'Up close', line: 'Nacre, laid down in thousands of fine layers.' },
  { at: [0.42, 0.57], eyebrow: 'Lustre', line: 'Each layer turns the light a little.' },
  { at: [0.62, 0.78], eyebrow: 'Craft', line: 'Then it meets gold.' },
];

export function PearlJourney({ href }: { href: string }) {
  const beats = useRef<Array<HTMLDivElement | null>>([]);
  const finale = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);

  const paint = useCallback((p: number) => {
    BEATS.forEach((b, i) => {
      const el = beats.current[i];
      if (!el) return;
      const o = i === 0 ? 1 - smooth(b.at[1] - 0.04, b.at[1], p) : windowed(b.at[0], b.at[1], p);
      el.style.opacity = String(o);
      el.style.transform = `translate3d(0, ${((1 - o) * 14).toFixed(1)}px, 0)`;
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    });
    // Shade behind the words while the pearl is in close-up (left on wide screens, along the bottom on phones).
    if (shade.current) shade.current.style.opacity = String(smooth(0.17, 0.24, p) * (1 - smooth(0.76, 0.82, p)));
    const f = finale.current;
    if (f) {
      const o = smooth(0.86, 0.94, p);
      f.style.opacity = String(o);
      f.style.transform = `translate3d(0, ${((1 - o) * 18).toFixed(1)}px, 0)`;
      f.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      f.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
    }
  }, []);

  const { root, canvas, mode, ready } = useCinematic({
    onScroll: paint,
    load: async (cv, quality) => {
      const { createPearlScene } = await import('./pearl-scene');
      return createPearlScene(cv, { quality, onFrame: paint, pearlPhoto: `/nacre/pearl-real.webp?v=${FRAMES_V}` });
    },
  });

  if (mode === 'static') {
    return (
      <section aria-label="Nature's art" className="relative overflow-hidden bg-[#082b34] text-[#f7f3e9]">
        <img
          src={`/nacre/pearl-real.webp?v=${FRAMES_V}`}
          alt="A half-round pearl from our farms"
          loading="lazy"
          className="mx-auto block w-[min(60vw,420px)] pt-[18svh] pb-[30svh]"
        />
        <Finale href={href} className="absolute inset-x-0 bottom-[8%]" />
      </section>
    );
  }

  return (
    <section ref={root} aria-label="Nature's art" className="relative h-[320svh] lg:h-[400svh]">
      {/* 4 screens long, on the page's own sea; a soft pool of shade (clear at the edges, so no seam) behind the pendant. */}
      <div className="sticky top-0 h-[100svh] overflow-hidden bg-[radial-gradient(ellipse_70%_60%_at_50%_50%,rgb(4_22_28/0.5),transparent_75%)]">
        <canvas
          ref={canvas}
          aria-hidden
          className="absolute inset-0 h-full w-full"
          style={{ opacity: ready ? 1 : 0, transition: 'opacity 1.2s var(--ease-silk)' }}
        />
        <div
          ref={shade}
          aria-hidden
          style={{ opacity: 0 }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[rgb(4_22_28/0.75)] to-transparent lg:inset-y-0 lg:left-0 lg:right-auto lg:h-auto lg:w-[50%] lg:bg-gradient-to-r"
        />
        {BEATS.map((b, i) => (
          <div
            key={b.line}
            ref={(el) => {
              beats.current[i] = el;
            }}
            style={i ? { opacity: 0, visibility: 'hidden' } : undefined}
            className="pointer-events-none absolute inset-x-0 bottom-[16%] px-14 text-center text-[#f7f3e9] lg:px-6 lg:bottom-auto lg:top-1/2 lg:left-[7%] lg:right-auto lg:max-w-sm lg:-translate-y-1/2 lg:text-left"
          >
            <p className="lux-track text-[11px] text-[#e9dcc0]/75">{b.eyebrow}</p>
            <p className="mt-3 font-serif text-[clamp(24px,3vw,44px)] leading-[1.12] [text-shadow:0_2px_18px_rgb(0_0_0/0.45)]">{b.line}</p>
          </div>
        ))}
        <div
          ref={finale}
          style={{ opacity: 0, visibility: 'hidden' }}
          className="absolute inset-x-0 bottom-[7%]"
        >
          <Finale href={href} />
        </div>
      </div>
    </section>
  );
}

function Finale({ href, className = '' }: { href: string; className?: string }) {
  return (
    <div className={`px-6 text-center text-[#f7f3e9] ${className}`}>
      <h2 className="font-serif text-[clamp(28px,4.2vw,64px)] leading-[1.05]">
        Nature&rsquo;s Art. <span className="italic text-[#e9dcc0]">Timelessly Yours.</span>
      </h2>
      <Link
        href={href}
        className="lux-track mt-7 inline-flex min-h-11 items-center border border-[#e9dcc0]/60 px-8 text-[11px] text-[#f7f3e9] transition-colors duration-500 hover:bg-[#e9dcc0] hover:text-ink"
      >
        Discover the collection
      </Link>
    </div>
  );
}
