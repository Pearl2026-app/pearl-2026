'use client';
// Home hero (Dec 2026): one continuous camera move, played by scroll (pinned for ~5 screens).
//   0.00–0.15  straight down on open water, a pale oyster floating at the centre    "Born From The Depths."
//   0.15–0.30  rings spread from it as the camera comes down
//   0.30–0.45  the oyster opens on its pearl                                       "The sea, made tangible."
//   0.45–0.60  the pearl lifts out and hangs above the shell
//   0.60–0.75  round to a low, frontal view at the waterline                       "Salt on skin. Softness within."
//   0.75–0.90  shell and pearl settle beneath the surface; the camera follows them under
//   0.90–1.00  the closing composition under water: "Nature's Rarest Creation.", the collection, the categories
// Text fades in and out in place; it never moves. The 3D scene loads after first paint; until then (and for reduced
// motion or no WebGL) a still stands in.
import Link from 'next/link';
import { useCallback, useRef } from 'react';
import { smooth, useCinematic } from './use-cinematic';

export interface HeroCategory {
  label: string;
  href: string;
  image: string | null;
}

const LINES: Array<{ at: [number, number]; eyebrow?: string; text: string }> = [
  { at: [0.0, 0.15], eyebrow: 'Sahyadri Pearls', text: 'Born From The Depths.' },
  { at: [0.31, 0.45], text: 'The sea, made tangible.' },
  { at: [0.6, 0.75], text: 'Salt on skin. Softness within.' },
];
const FADE = 0.025;
const FINAL = 0.9;

export function OceanExperience({ categories, href }: { categories: HeroCategory[]; href: string }) {
  const lines = useRef<Array<HTMLDivElement | null>>([]);
  const sub = useRef<HTMLParagraphElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const closing = useRef<HTMLDivElement>(null);
  const tray = useRef<HTMLDivElement>(null);
  const tiles = useRef<Array<HTMLLIElement | null>>([]);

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
    const show = (el: HTMLElement | null, o: number) => {
      if (!el) return;
      el.style.opacity = String(o);
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
    };
    show(closing.current, smooth(FINAL, FINAL + 0.05, p));
    const t = smooth(FINAL + 0.02, FINAL + 0.07, p);
    show(tray.current, t);
    tiles.current.forEach((el, k) => {
      if (!el) return;
      const o = smooth(FINAL + 0.02 + k * 0.008, FINAL + 0.06 + k * 0.008, p);
      el.style.opacity = String(o);
      el.style.transform = `translate3d(0, ${((1 - o) * 18).toFixed(1)}px, 0)`;
    });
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

  if (mode === 'static') return <OceanStill categories={categories} href={href} />;

  return (
    <section
      ref={root}
      aria-label="Born from the depths"
      className="relative h-[480svh] bg-[#0b4446] lg:h-[600svh]"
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
          className="pointer-events-none absolute inset-y-0 left-0 w-full bg-[linear-gradient(90deg,rgba(4,22,30,0.4),rgba(4,22,30,0)_55%)] lg:w-[60%]"
        />

        {LINES.map((l, i) => (
          <div
            key={l.text}
            ref={(el) => {
              lines.current[i] = el;
            }}
            style={i ? { opacity: 0, visibility: 'hidden' } : undefined}
            className="pointer-events-none absolute top-[14%] left-0 max-w-[40rem] px-6 text-white lg:top-1/2 lg:left-[6%] lg:-translate-y-1/2 lg:px-0"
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

        {/* The close: the line, the collection, and the way into each category. */}
        <div
          ref={closing}
          style={{ opacity: 0, visibility: 'hidden' }}
          className="absolute top-[11%] left-0 max-w-[36rem] px-6 text-white lg:top-[24%] lg:left-[6%] lg:px-0"
        >
          <Closing href={href} />
        </div>
        {categories.length > 0 && (
          <div
            ref={tray}
            style={{ opacity: 0, visibility: 'hidden' }}
            className="absolute inset-x-0 bottom-5 lg:right-auto lg:bottom-[8%] lg:left-[6%]"
          >
            <Categories categories={categories} tiles={tiles} />
          </div>
        )}
      </div>
    </section>
  );
}

function Closing({ href }: { href: string }) {
  return (
    <>
      <h2 className="font-serif text-[clamp(40px,5.2vw,84px)] leading-[1.0] font-normal tracking-[-0.015em]">
        Nature&rsquo;s Rarest Creation.
      </h2>
      <p className="font-sub mt-5 max-w-[24rem] text-[16px] leading-relaxed text-white/85 lg:text-[18px]">
        An extraordinary beauty, born from the ocean.
      </p>
      <Link
        href={href}
        className="lux-track mt-7 inline-flex min-h-11 items-center gap-3 border-b border-white/60 pb-1 text-[11px] text-white transition-colors duration-500 hover:border-white"
      >
        Discover the Collection <span aria-hidden>→</span>
      </Link>
    </>
  );
}

function Categories({
  categories,
  tiles,
}: {
  categories: HeroCategory[];
  tiles?: React.RefObject<Array<HTMLLIElement | null>>;
}) {
  return (
    <nav aria-label="Shop by category">
      <ul className="no-scrollbar flex snap-x gap-2.5 overflow-x-auto px-4 lg:gap-3 lg:overflow-visible lg:px-0">
        {categories.map((c, k) => (
          <li
            key={c.href}
            ref={
              tiles
                ? (el) => {
                    tiles.current[k] = el;
                  }
                : undefined
            }
            className="shrink-0 snap-start"
          >
            <Link
              href={c.href}
              className="group block w-[100px] overflow-hidden rounded-[20px] border border-white/20 bg-white/10 text-white shadow-[0_24px_60px_-30px_rgba(0,0,0,0.7)] backdrop-blur-[22px] transition-colors duration-500 hover:border-white/50 lg:w-[112px]"
            >
              <span className="nacre m-1.5 block h-[84px] overflow-hidden rounded-[14px] lg:h-[96px]">
                {c.image && (
                  <img
                    src={c.image}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-contain p-2.5 mix-blend-multiply transition-transform duration-700 group-hover:scale-105"
                  />
                )}
              </span>
              <span className="block truncate px-3 pt-0.5 pb-2.5 text-[10px] lux-track">{c.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Reduced motion or no WebGL: the same story in stills. */
function OceanStill({ categories, href }: { categories: HeroCategory[]; href: string }) {
  return (
    <section aria-label="Born from the depths" className="bg-[#0b4446] text-white">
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
      <div className="relative flex min-h-[88svh] flex-col justify-between gap-10 overflow-hidden py-10 lg:px-[6%] lg:py-[8%]">
        <img
          src="/cinematic/oyster-open.webp"
          alt="A pearl above an open oyster, under water"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative max-w-[36rem] px-6 lg:px-0">
          <Closing href={href} />
        </div>
        {categories.length > 0 && (
          <div className="relative">
            <Categories categories={categories} />
          </div>
        )}
      </div>
    </section>
  );
}
