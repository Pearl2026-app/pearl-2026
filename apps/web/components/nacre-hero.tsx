'use client';
// Home hero in the NACRE style: a sea backdrop that slowly pushes in as you scroll (drawn in CSS, or a photo passed
// in as `photo`), the signature ring resting in a pool of light and turning a full 360° with the scroll (drawn frame by frame from /public/nacre/ring),
// a loading veil, the serif headline with one italic word, a glass pill, and the bottom rail with scroll cue and
// progress. Reduced motion: one still frame, no scroll effects.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import s from './nacre-hero.module.css';

const FRAMES = 120;
const src = (i: number) => `/nacre/ring/${String(i).padStart(3, '0')}.webp`;
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

// Where the ring sits in each backdrop (fractions of a 16:9 or 9:16 frame) and how wide it is against it.
const WIDE = { w: 1920, h: 1080, cx: 0.5, cy: 0.54, ring: 0.24 };
const TALL = { w: 1080, h: 1920, cx: 0.5, cy: 0.5, ring: 0.5 };

export function NacreHero({
  href,
  wordmark = 'SAHYADRI',
  photo,
}: {
  href: string;
  wordmark?: string;
  /** Optional backdrop photo: a 16:9 image and, for phones, a 9:16 one. Without it the sea is drawn in CSS. */
  photo?: { wide: string; tall?: string };
}) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLCanvasElement>(null);
  const pool = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = section.current;
    const st = stage.current;
    const cv = ring.current;
    const ctx = cv?.getContext('2d');
    if (!el || !st || !cv || !ctx) return;
    // The site header is sticky, so the stage pins just below it and fills the rest of the screen.
    let top = 0;
    const measureTop = () => {
      const head = document.querySelector('header');
      const pos = head ? getComputedStyle(head).position : '';
      top = head && (pos === 'sticky' || pos === 'fixed') ? head.offsetHeight : 0;
      el.style.setProperty('--nh-top', `${top}px`);
    };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const imgs: HTMLImageElement[] = [];
    let current = -1;
    let raf = 0;
    let box = { x: 0, y: 0, w: 0, h: 0 };

    // Place the ring canvas over the shell, following object-fit: cover of whichever backdrop is showing.
    const place = () => {
      const vw = st.clientWidth;
      const vh = st.clientHeight;
      const art = vw / vh < 0.9 ? TALL : WIDE;
      const k = Math.max(vw / art.w, vh / art.h);
      const w = art.w * k * art.ring;
      const h = w * (880 / 720);
      box = { x: vw / 2 + (art.cx - 0.5) * art.w * k - w / 2, y: vh / 2 + (art.cy - 0.5) * art.h * k - h / 2, w, h };
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.style.left = `${box.x}px`;
      cv.style.top = `${box.y}px`;
      cv.style.width = `${w}px`;
      cv.style.height = `${h}px`;
      if (pool.current) {
        const ps = pool.current.style;
        ps.left = `${box.x - w * 0.35}px`;
        ps.top = `${box.y + h * 0.2}px`;
        ps.width = `${w * 1.7}px`;
        ps.height = `${h * 0.9}px`;
      }
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      current = -1;
    };

    const nearest = (i: number) => {
      for (let d = 0; d < FRAMES; d++) {
        const a = imgs[(i + d) % FRAMES];
        if (a?.complete && a.naturalWidth) return a;
        const b = imgs[(i - d + FRAMES) % FRAMES];
        if (b?.complete && b.naturalWidth) return b;
      }
      return null;
    };
    const draw = (i: number) => {
      if (i === current) return;
      const img = nearest(i);
      if (!img) return;
      current = i;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
    };

    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = still ? 0 : clamp((top - r.top) / Math.max(1, r.height - st.clientHeight));
      draw(Math.round(p * (FRAMES - 1)));
      if (still) return;
      if (bg.current) bg.current.style.transform = `scale(${1 + p * 0.14})`;
      cv.style.transform = `translate3d(0, ${-p * 6}vh, 0) scale(${1 + p * 0.12})`;
      if (copy.current) {
        const o = clamp(1 - p * 2.4);
        copy.current.style.opacity = String(o);
        copy.current.style.transform = `translate3d(0, ${-p * 70}px, 0)`;
        copy.current.style.pointerEvents = o < 0.1 ? 'none' : '';
      }
      if (track.current) track.current.style.transform = `scaleX(${p})`;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    // First frame and backdrop first, then the rest of the turn in the background.
    const first = new Image();
    first.src = src(0);
    imgs[0] = first;
    first.onload = () => {
      place();
      schedule();
      setReady(true);
      if (still) return;
      for (let i = 1; i < FRAMES; i++) {
        const im = new Image();
        im.decoding = 'async';
        im.src = src(i);
        im.onload = schedule;
        imgs[i] = im;
      }
    };
    const safety = setTimeout(() => setReady(true), 2500);

    const onResize = () => {
      measureTop();
      place();
      schedule();
    };
    measureTop();
    place();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(safety);
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <section ref={section} className={s.hero} aria-labelledby="hero-title">
      <div ref={stage} className={s.stage}>
        <div className={`${s.veil} ${ready ? s.veilOpen : ''}`} aria-hidden="true">
          <b>{wordmark}</b>
          <span />
        </div>

        <div ref={bg} className={s.world} aria-hidden="true">
          {photo ? (
            <picture>
              {photo.tall && <source media="(max-aspect-ratio: 9/10)" srcSet={photo.tall} />}
              <img src={photo.wide} alt="" fetchPriority="high" decoding="async" />
            </picture>
          ) : (
            <div className={s.sea}>
              <i className={s.caustics} />
              <i className={`${s.caustics} ${s.causticsB}`} />
              <i className={s.rays} />
            </div>
          )}
        </div>
        <div ref={pool} className={s.pool} aria-hidden="true" />
        <div className={s.shade} aria-hidden="true" />
        <canvas ref={ring} className={s.ring} role="img" aria-label="Pearl ring in yellow gold" />

        <div className={s.content}>
          <div ref={copy} className={s.copy}>
            <p className={s.eyebrow}>Born of the sea</p>
            <h1 id="hero-title" className={s.title}>
              An ocean,
              <br />
              held <em>close.</em>
            </h1>
            <div className={s.bottom}>
              <p className={s.intro}>
                A quiet encounter.
                <br />
                Cultured pearl. Fine gold.
              </p>
              <Link className={s.pill} href={href}>
                Discover the collection <span className={s.arrow} aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>

        <div className={s.rail} aria-hidden="true">
          <span className={s.cue}>
            <b />
            Scroll to discover
          </span>
          <span className={s.journey}>
            01 / 03
            <span className={s.track}>
              <i ref={track} />
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}
