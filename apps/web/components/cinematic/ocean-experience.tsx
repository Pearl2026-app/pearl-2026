'use client';
// Home hero (Dec 2026): one continuous camera move, played by scroll (pinned for ~5 screens).
//   0.00–0.15  straight down through shallow water at a closed oyster        "Born From The Depths."
//   0.15–0.45  the oyster opens on its pearl                                  "The sea, made tangible."
//   0.45–0.58  the camera tilts up to the horizon, through a brief glitch     "Salt on skin. Softness within."
//   0.58–0.80  across the sea at dawn: shell above the waterline, pearl below "Let the world fall quiet."
//   0.80–1.00  below the surface, settling on the pearl; the piece's card comes in
// Text lines fade out, then the next fades in; they never move. The 3D scene loads after first paint; until then
// (and for reduced motion or no WebGL) a still stands in.
import Link from 'next/link';
import { useCallback, useRef } from 'react';
import { smooth, useCinematic } from './use-cinematic';

export interface FeaturedPiece {
  name: string;
  text: string;
  price: string;
  href: string;
  finishes: Array<{ label: string; href: string; current: boolean }>;
}

const LINES: Array<{ at: [number, number]; eyebrow?: string; text: string }> = [
  { at: [0.0, 0.15], eyebrow: 'Sahyadri Pearls', text: 'Born From The Depths.' },
  { at: [0.25, 0.45], text: 'The sea, made tangible.' },
  { at: [0.5, 0.58], text: 'Salt on skin. Softness within.' },
  { at: [0.6, 0.8], text: 'Let the world fall quiet.' },
];
const FADE = 0.025;

export function OceanExperience({ piece }: { piece: FeaturedPiece | null }) {
  const lines = useRef<Array<HTMLDivElement | null>>([]);
  const sub = useRef<HTMLParagraphElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);

  // Written straight to the DOM from the render loop, in step with the 3D (no React re-renders).
  const paint = useCallback((p: number) => {
    LINES.forEach((l, i) => {
      const el = lines.current[i];
      if (!el) return;
      const o = (i === 0 ? 1 : smooth(l.at[0], l.at[0] + FADE, p)) * (1 - smooth(l.at[1] - FADE, l.at[1], p));
      el.style.opacity = String(o);
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    });
    if (sub.current) sub.current.style.opacity = String(1 - smooth(0.06, 0.12, p));
    if (hint.current) hint.current.style.opacity = String(1 - smooth(0, 0.035, p));
    const c = card.current;
    if (c) {
      const o = smooth(0.86, 0.95, p);
      c.style.opacity = String(o);
      c.style.transform = `translate3d(0, ${((1 - o) * 20).toFixed(1)}px, 0)`;
      c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      c.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
    }
  }, []);

  const { root, canvas, mode, ready } = useCinematic({
    eager: true,
    onScroll: paint,
    load: async (cv, quality) => {
      const { createOceanScene } = await import('./ocean-scene');
      const s = createOceanScene(cv, { quality, onFrame: (f) => paint(f.progress) });
      const onMove = (e: PointerEvent) =>
        s.setPointer((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
      if (matchMedia('(pointer: fine)').matches)
        window.addEventListener('pointermove', onMove, { passive: true });
      const dispose = s.dispose;
      return { ...s, dispose: () => (window.removeEventListener('pointermove', onMove), dispose()) };
    },
  });

  if (mode === 'static') return <OceanStill piece={piece} />;

  return (
    <section
      ref={root}
      aria-label="Born from the depths"
      className="relative h-[480svh] bg-[#0c4652] lg:h-[600svh]"
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <img
          src="/cinematic/ocean-hero.webp"
          alt=""
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: ready ? 0 : 1, transition: 'opacity 1.4s var(--ease-silk)' }}
        />
        <canvas
          ref={canvas}
          aria-hidden
          className="absolute inset-0 h-full w-full"
          style={{ opacity: ready ? 1 : 0, transition: 'opacity 1.4s var(--ease-silk)' }}
        />
        {/* A soft shade behind the words, so white type holds on bright water and sky. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-[linear-gradient(90deg,rgba(4,22,30,0.38),rgba(4,22,30,0)_55%)] lg:w-[60%]"
        />

        {LINES.map((l, i) => (
          <div
            key={l.text}
            ref={(el) => {
              lines.current[i] = el;
            }}
            style={i ? { opacity: 0, visibility: 'hidden' } : undefined}
            className="pointer-events-none absolute top-[18%] left-0 max-w-[40rem] px-6 text-white lg:top-1/2 lg:left-[6%] lg:-translate-y-1/2 lg:px-0"
          >
            {l.eyebrow && <p className="lux-track mb-5 text-[11px] text-white/75">{l.eyebrow}</p>}
            {i === 0 ? (
              <h1 className="font-serif text-[clamp(44px,6.6vw,104px)] leading-[0.98] font-normal tracking-[-0.015em]">
                {l.text}
              </h1>
            ) : (
              <p className="font-serif text-[clamp(40px,5.6vw,88px)] leading-[1.0] font-normal tracking-[-0.015em]">
                {l.text}
              </p>
            )}
            {i === 0 && (
              <p
                ref={sub}
                className="font-sub mt-6 max-w-[26rem] text-[16px] leading-relaxed text-white/85 lg:text-[18px]"
              >
                Some treasures are created by nature. Others are simply discovered.
              </p>
            )}
          </div>
        ))}

        <div
          ref={hint}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-8 flex flex-col items-center gap-3 text-white/75"
        >
          <span className="lux-track text-[10px]">Scroll</span>
          <span className="relative h-12 w-px overflow-hidden bg-white/20">
            <span className="cine-scroll-dot absolute inset-x-0 top-0 h-4 bg-white" />
          </span>
        </div>

        {piece && (
          <div
            ref={card}
            style={{ opacity: 0, visibility: 'hidden' }}
            className="absolute inset-x-4 bottom-4 lg:inset-x-auto lg:top-1/2 lg:right-[6%] lg:bottom-auto lg:-mt-[190px] lg:w-[380px]"
          >
            <PieceCard piece={piece} />
          </div>
        )}
      </div>
    </section>
  );
}

function PieceCard({ piece }: { piece: FeaturedPiece }) {
  return (
    <div className="rounded-[26px] border border-white/20 bg-white/10 p-5 text-white sm:p-6 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.6)] backdrop-blur-[24px] lg:p-8">
      <p className="lux-track text-[10px] text-white/70">The Signature Collection</p>
      <h2 className="mt-2 font-serif text-[26px] sm:mt-3 sm:text-[30px] leading-[1.05] font-normal lg:text-[36px]">
        {piece.name}
      </h2>
      <p className="mt-3 hidden text-[13px] leading-relaxed text-white/80 sm:block">{piece.text}</p>
      {piece.finishes.length > 1 && (
        <div className="mt-5">
          <p className="lux-track text-[10px] text-white/60">Finish</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {piece.finishes.map((f) => (
              <Link
                key={f.href}
                href={f.href}
                aria-current={f.current || undefined}
                className={`rounded-full border px-3.5 py-1.5 text-[12px] transition-colors duration-500 ${f.current ? 'border-white bg-white text-ink' : 'border-white/30 text-white hover:border-white'}`}
              >
                {f.label}
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/15 pt-5">
        <span className="price text-[15px] whitespace-nowrap lg:text-[17px]">{piece.price}</span>
        <Link
          href={piece.href}
          className="lux-track inline-flex min-h-11 items-center rounded-full bg-white px-6 text-[11px] whitespace-nowrap text-ink transition-colors duration-500 hover:bg-[#e9dcc0]"
        >
          View the piece
        </Link>
      </div>
    </div>
  );
}

/** Reduced motion or no WebGL: the same story in stills. */
function OceanStill({ piece }: { piece: FeaturedPiece | null }) {
  return (
    <section aria-label="Born from the depths" className="bg-[#0c4652] text-white">
      <div className="relative flex min-h-[88svh] items-center overflow-hidden px-6 lg:px-[6%]">
        <img
          src="/cinematic/ocean-hero.webp"
          alt=""
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative max-w-[40rem]">
          <p className="lux-track mb-5 text-[11px] text-white/75">Sahyadri Pearls</p>
          <h1 className="font-serif text-[clamp(44px,6.6vw,104px)] leading-[0.98] font-normal">
            Born From The Depths.
          </h1>
          <p className="font-sub mt-6 max-w-[26rem] text-[16px] leading-relaxed text-white/85 lg:text-[18px]">
            Some treasures are created by nature. Others are simply discovered.
          </p>
        </div>
      </div>
      <div className="relative flex min-h-[80svh] items-end overflow-hidden px-4 py-10 lg:items-center lg:justify-end lg:px-[6%]">
        <img
          src="/cinematic/oyster-open.webp"
          alt="An open pearl oyster with its pearl, under water"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {piece && (
          <div className="relative w-full lg:w-[380px]">
            <PieceCard piece={piece} />
          </div>
        )}
      </div>
    </section>
  );
}
