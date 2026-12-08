'use client';
// The home page below the hero, under water: deep teal sea with sun from above, light shafts, drifting caustics and
// slow particles, pinned behind the content while the visitor scrolls (the wrapper's clip-path keeps the fixed layer
// inside it). Everything inside switches to light-on-sea colours through the theme variables (.uw in globals.css).
import { useEffect, useRef, type ReactNode } from 'react';

export function Underwater({ children }: { children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = wrap.current;
    const c = cv.current;
    const ctx = c?.getContext('2d');
    if (!el || !c || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const motes = Array.from({ length: 60 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.5 + 0.3,
      v: Math.random() * 0.00022 + 0.00006,
    }));
    let raf = 0;
    let on = false;
    const size = () => {
      c.width = window.innerWidth;
      c.height = window.innerHeight;
    };
    const draw = (t: number) => {
      raf = 0;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#e9fbff';
      for (const m of motes) {
        const y = (((m.y - t * m.v) % 1) + 1) % 1;
        ctx.globalAlpha = 0.18 + m.r * 0.16;
        ctx.beginPath();
        ctx.arc(m.x * c.width + Math.sin(t / 1100 + m.y * 9) * 7, y * c.height, m.r, 0, 7);
        ctx.fill();
      }
      if (on) raf = requestAnimationFrame(draw);
    };
    const io = new IntersectionObserver(([e]) => {
      on = e.isIntersecting;
      if (on && !raf) raf = requestAnimationFrame(draw);
    });
    size();
    io.observe(el);
    window.addEventListener('resize', size);
    return () => {
      on = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', size);
    };
  }, []);

  return (
    <div ref={wrap} className="uw">
      <div className="uw-bg" aria-hidden="true">
        <i className="uw-glow" />
        <i className="uw-rays" />
        <i className="uw-caustics" />
        <canvas ref={cv} className="uw-motes" />
        <i className="uw-floor" />
      </div>
      {children}
    </div>
  );
}
