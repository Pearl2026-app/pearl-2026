'use client';
// The home page below the hero, under water: the same sunlit underwater photo as the hero's last chapter, with slow
// drifting particles, pinned behind the content while the visitor scrolls (the wrapper's clip-path keeps the fixed layer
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
    const motes = Array.from({ length: window.innerWidth < 768 ? 28 : 60 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.5 + 0.3,
      v: Math.random() * 0.00022 + 0.00006,
    }));
    let raf = 0;
    let on = false;
    // Phones resize the window as the address bar slides while scrolling: re-allocating the canvas then only stutters,
    // so it is resized for a change of width (rotation), or when it would be clearly too short.
    const size = () => {
      if (c.width === window.innerWidth && Math.abs(c.height - window.innerHeight) < window.innerHeight * 0.2) return;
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
        <canvas ref={cv} className="uw-motes" />
      </div>
      {children}
    </div>
  );
}
