'use client';
// The journey of a pearl (Dec 2026): a pinned scroll story around a photograph of one of our own pearls (a
// half-round from our farms; client, 24 Dec). It replaces the 3D pendant, which read as plastic: the pearl rests in
// the water, comes up close, light passes over its nacre, and it settles above the closing line.
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { FRAMES_V } from '../nacre-hero';

const PEARL = `/nacre/pearl-real.webp?v=${FRAMES_V}`;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, p: number) => {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const windowed = (a: number, b: number, p: number) => smooth(a, a + 0.05, p) * (1 - smooth(b - 0.05, b, p));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const BEATS: Array<{ at: [number, number]; eyebrow: string; line: string }> = [
  { at: [0.0, 0.2], eyebrow: 'The journey of a pearl', line: 'It begins inside a living mussel.' },
  { at: [0.24, 0.42], eyebrow: 'Up close', line: 'Nacre, laid down in thousands of fine layers.' },
  { at: [0.46, 0.64], eyebrow: 'Lustre', line: 'Each layer turns the light a little.' },
  { at: [0.68, 0.82], eyebrow: 'Craft', line: 'Then it is crafted into jewellery.' },
];

export function PearlJourney({ href }: { href: string }) {
  const root = useRef<HTMLElement>(null);
  const pearl = useRef<HTMLDivElement>(null);
  const sheen = useRef<HTMLDivElement>(null);
  const setting = useRef<SVGGElement>(null);
  const cap = useRef<SVGGElement>(null);
  const beats = useRef<Array<HTMLDivElement | null>>([]);
  const finale = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Phones: the pearl moves with the scroll only (no idle drift every frame), which keeps scrolling smooth.
    const touch = window.matchMedia('(hover: none)').matches;
    let raf = 0;
    let on = false;
    const paint = (t: number) => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const H = window.innerHeight;
      const W = window.innerWidth;
      const wide = W >= 1024;
      const p = clamp(-r.top / Math.max(1, r.height - H));
      // The pearl: centred → close up (to the right on wide screens, words on the left) → back, above the finale.
      const close = smooth(0.2, 0.3, p) * (1 - smooth(0.62, 0.74, p));
      const settle = smooth(0.82, 0.92, p);
      const s = lerp(1, wide ? 1.45 : 1.2, close) * lerp(1, 0.72, settle);
      const x = (wide ? W * 0.18 : 0) * close;
      const y = lerp(0, -H * (wide ? 0.12 : 0.14), settle) + (wide ? 0 : -H * 0.08 * close);
      const idle = still || touch;
      const bob = idle ? 0 : Math.sin(t / 1600) * 6;
      const rot = idle ? 0 : Math.sin(t / 2600) * 2.5;
      if (pearl.current) pearl.current.style.transform = `translate3d(${x}px, ${y + bob}px, 0) scale(${s}) rotate(${rot}deg)`;
      // Light passing over the nacre in the "Lustre" beat (and slowly, always).
      if (sheen.current) {
        const sweep = still ? 0.5 : (touch ? 0 : ((t / 9000) % 1) * 0.5) + smooth(0.46, 0.64, p);
        sheen.current.style.backgroundPosition = `${lerp(140, -40, sweep % 1)}% 0`;
        sheen.current.style.opacity = String(0.35 + 0.4 * windowed(0.46, 0.64, p));
      }
      // Craft: a gold cap and bail settle onto the pearl and a chain appears, so the pearl becomes a pendant, and
      // stays one through the closing line.
      const craft = smooth(0.66, 0.76, p);
      if (setting.current) setting.current.style.opacity = String(craft);
      if (cap.current) cap.current.style.transform = `translateY(${((1 - craft) * -60).toFixed(1)}px)`;
      BEATS.forEach((b, i) => {
        const node = beats.current[i];
        if (!node) return;
        const o = i === 0 ? 1 - smooth(b.at[1] - 0.04, b.at[1], p) : windowed(b.at[0], b.at[1], p);
        node.style.opacity = String(o);
        node.style.transform = `translate3d(0, ${((1 - o) * 14).toFixed(1)}px, 0)`;
        node.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      });
      if (shade.current) shade.current.style.opacity = String(close);
      const f = finale.current;
      if (f) {
        const o = smooth(0.86, 0.94, p);
        f.style.opacity = String(o);
        f.style.transform = `translate3d(0, ${((1 - o) * 18).toFixed(1)}px, 0)`;
        f.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        f.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
      }
      if (on && !still && !touch) raf = requestAnimationFrame(paint);
    };
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !raf) raf = requestAnimationFrame(paint);
    });
    io.observe(el);
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    raf = requestAnimationFrame(paint);
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <section ref={root} aria-label="Nature's art" className="relative h-[300svh] lg:h-[400svh]">
      <div className="sticky top-0 h-[100svh] overflow-hidden bg-[radial-gradient(ellipse_70%_60%_at_50%_50%,rgb(4_22_28/0.45),transparent_75%)]">
        <div className="absolute inset-0 grid place-items-center">
          <div ref={pearl} className="relative w-[min(52vw,360px)] will-change-transform lg:w-[min(30vw,460px)]">
            {/* A soft shadow under the pearl, drawn once (a CSS drop-shadow filter would be redrawn as it moves). */}
            <span aria-hidden className="absolute inset-x-[8%] -bottom-[10%] h-[22%] rounded-[50%] bg-[radial-gradient(closest-side,rgb(0_0_0/0.45),transparent)]" />
            <img src={PEARL} alt="A half-round pearl from our farms" className="relative block w-full" />
            <PendantSetting groupRef={setting} capRef={cap} />
            {/* Light band clipped to the pearl's own outline. */}
            <div
              ref={sheen}
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage: 'linear-gradient(105deg, transparent 40%, rgb(255 250 240 / 0.35) 50%, transparent 60%)',
                backgroundSize: '250% 100%',
                WebkitMaskImage: `url(${PEARL})`,
                maskImage: `url(${PEARL})`,
                WebkitMaskSize: '100% 100%',
                maskSize: '100% 100%',
              }}
            />
          </div>
        </div>
        <div
          ref={shade}
          aria-hidden
          style={{ opacity: 0 }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[rgb(4_22_28/0.75)] to-transparent lg:inset-y-0 lg:left-0 lg:right-auto lg:h-auto lg:w-[50%] lg:bg-gradient-to-r"
        />
        {BEATS.map((b, i) => (
          <div
            key={b.line}
            ref={(node) => {
              beats.current[i] = node;
            }}
            style={i ? { opacity: 0, visibility: 'hidden' } : undefined}
            className="pointer-events-none absolute inset-x-0 bottom-[16%] px-14 text-center lg:px-6 text-[#f7f3e9] lg:bottom-auto lg:left-[7%] lg:right-auto lg:top-1/2 lg:max-w-sm lg:-translate-y-1/2 lg:text-left"
          >
            <p className="lux-track text-[11px] text-[#e9dcc0]/75">{b.eyebrow}</p>
            <p className="mt-3 font-serif text-[clamp(24px,3vw,44px)] leading-[1.12] [text-shadow:0_2px_18px_rgb(0_0_0/0.45)]">{b.line}</p>
          </div>
        ))}
        <div ref={finale} style={{ opacity: 0, visibility: 'hidden' }} className="absolute inset-x-0 bottom-[9%]">
          <div className="px-6 text-center text-[#f7f3e9]">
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
        </div>
      </div>
    </section>
  );
}

/**
 * The pendant setting drawn over the pearl photo (same box: 1000 × 762, the pearl's top at x 500, y ≈ 8): a gold
 * cap with milgrain, a bail, and a fine chain rising out of frame.
 */
function PendantSetting({ groupRef, capRef }: { groupRef: React.Ref<SVGGElement>; capRef: React.Ref<SVGGElement> }) {
  return (
    <svg aria-hidden viewBox="0 0 1000 762" overflow="visible" className="pointer-events-none absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id="pj-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff1c4" />
          <stop offset="0.35" stopColor="#e2b85a" />
          <stop offset="0.7" stopColor="#a87926" />
          <stop offset="1" stopColor="#f3d68c" />
        </linearGradient>
        <linearGradient id="pj-chain" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#f0d28a" />
          <stop offset="1" stopColor="#c9962f" stopOpacity="0.6" />
        </linearGradient>
      </defs>
      <g ref={groupRef} style={{ opacity: 0 }}>
        {/* Chain: two strands from the bail, rising out of the frame. */}
        <g fill="none" stroke="url(#pj-chain)" strokeWidth="7" strokeLinecap="round" strokeDasharray="16 7">
          <path d="M 500 -128 C 440 -420, 300 -900, 120 -1700" />
          <path d="M 500 -128 C 560 -420, 700 -900, 880 -1700" />
        </g>
        <g ref={capRef}>
          {/* Bail */}
          <ellipse cx="500" cy="-82" rx="30" ry="46" fill="none" stroke="url(#pj-gold)" strokeWidth="14" />
          {/* Cap hugging the top of the pearl */}
          <path
            d="M 368 46 C 400 6, 450 -16, 500 -18 C 550 -16, 600 6, 632 46 C 600 30, 552 18, 500 18 C 448 18, 400 30, 368 46 Z"
            fill="url(#pj-gold)"
            stroke="#8a6418"
            strokeWidth="2"
          />
          <path d="M 466 -18 L 470 -40 L 530 -40 L 534 -18 Z" fill="url(#pj-gold)" stroke="#8a6418" strokeWidth="2" />
          {[392, 420, 448, 476, 500, 524, 552, 580, 608].map((x, i) => (
            <circle key={x} cx={x} cy={[34, 20, 10, 4, 2, 4, 10, 20, 34][i]} r="4.5" fill="#fff3cf" opacity="0.9" />
          ))}
        </g>
      </g>
    </svg>
  );
}
