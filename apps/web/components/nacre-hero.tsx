'use client';
// Home hero in the NACRE style, as a five-chapter scroll journey: the signature ring resting on a sunlit sea, a dive
// below the surface, three chapters while the ring turns and drifts in open water, then the shop card beside the ring
// (tinted to the chosen gold). The sea is drawn in CSS; pass `surface` / `depth` photos to use real imagery instead. The ring is drawn frame
// by frame from /public/nacre/ring (120 turntable stills, background removed). Reduced motion: the first chapter only.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { formatINR } from '@sahyadri/shared';
import type { FinishOption } from '@/lib/types';
import { finishShort } from './finish-swatches';
import s from './nacre-hero.module.css';

const FRAMES = 120;
const src = (i: number) => `/nacre/ring/${String(i).padStart(3, '0')}.webp`;
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)));

type FilmSrc = { dir: string; count: number; w: number; h: number };
const FILM_END = 0.3;
// With an opening film the hero is 1.6 screens of film, then 2 screens for the ring's chapters. The timeline below is
// written on one 0–1 scale (film 0–0.3, ring 0.3–1); toP/fromP map the scroll onto it.
const FILM_SCREENS = 1.62;
const RING_SCREENS = 2;
const SPLIT = FILM_SCREENS / (FILM_SCREENS + RING_SCREENS);
const toP = (raw: number) => (raw < SPLIT ? (raw / SPLIT) * FILM_END : FILM_END + ((raw - SPLIT) / (1 - SPLIT)) * (1 - FILM_END));
const fromP = (p: number) => (p < FILM_END ? (p / FILM_END) * SPLIT : SPLIT + ((p - FILM_END) / (1 - FILM_END)) * (1 - SPLIT));
// The turntable stills are the yellow-gold ring; rose and white are shown by tinting them.
const TINT: Record<string, string> = {
  yellow: '',
  rose: 'sepia(0.3) saturate(1.35) hue-rotate(-20deg) brightness(1.02)',
  white: 'saturate(0.06) brightness(1.1) contrast(1.04)',
};

const LABELS = ['Scroll to discover', 'The origin', 'The journey', 'The craft', 'Made to be yours'];
const MARKS = [0, 0.25, 0.46, 0.66, 0.86];
// Where the shell sits in the surface photos (fractions of the image).
const SHELL = { wide: { w: 1920, h: 1080, cx: 0.5, cy: 0.546 }, tall: { w: 1080, h: 1920, cx: 0.5, cy: 0.495 } };

export function NacreHero({
  href,
  collectionHref = '/collections/signature',
  surface,
  depth,
  film,
  finishes,
  turntableId,
}: {
  href: string;
  /** The whole collection: the opening button and the shop card's second link. */
  collectionHref?: string;
  /** Optional photos: the sea seen from above (16:9, plus 9:16 for phones), and the open water below. Without them
   *  both are drawn in CSS. With a surface photo the ring is placed on its centre object (a shell), as set in SHELL. */
  surface?: { wide: string; tall?: string };
  depth?: string;
  /** Optional opening film as numbered stills (000.webp…), scrubbed by the scroll in the first chapter in place of the
   *  surface: `tall` for phones and `wide` for wider screens (w/h is the stills' size). A portrait film on a wide screen
   *  sits in the middle over a soft fill. While the film plays the site header is hidden and the hero covers the top
   *  of the page; the header comes back when the film is done. */
  film?: { tall: FilmSrc; wide?: FilmSrc };
  /** The ring's finishes (each its own product) for the shop card; the turning ring is the `turntableId` one. */
  finishes?: FinishOption[] | null;
  turntableId?: string;
}) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const depthRef = useRef<HTMLDivElement>(null);
  const motesRef = useRef<HTMLCanvasElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLCanvasElement>(null);
  const filmRef = useRef<HTMLCanvasElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  // The finish chosen in the shop card: its own product, photo, SKU and price.
  const [finishId, setFinishId] = useState(turntableId ?? finishes?.[0]?.id ?? '');
  const sel = finishes?.find((f) => f.id === finishId) ?? null;
  const tone = (sel?.label ?? '').toLowerCase();
  const tint = TINT[tone.includes('rose') ? 'rose' : tone.includes('white') ? 'white' : 'yellow'];
  const onShell = Boolean(surface) && !film;
  const filmKey = film ? JSON.stringify(film) : '';

  const goTo = (i: number) => {
    const el = section.current;
    const st = stage.current;
    if (!el || !st) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const headH = parseFloat(getComputedStyle(el).getPropertyValue('--nh-top')) || 0;
    window.scrollTo({ top: top - headH + (film ? fromP(MARKS[i]) : MARKS[i]) * (el.offsetHeight - st.clientHeight) + 2, behavior: 'smooth' });
  };

  useEffect(() => {
    const el = section.current;
    const st = stage.current;
    const cv = ring.current;
    const mc = motesRef.current;
    const ctx = cv?.getContext('2d');
    const mctx = mc?.getContext('2d');
    if (!el || !st || !cv || !mc || !ctx || !mctx) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const films: { tall: FilmSrc; wide?: FilmSrc } | null = filmKey ? JSON.parse(filmKey) : null;
    const pick = films ? (films.wide && window.innerWidth / window.innerHeight >= 0.9 ? films.wide : films.tall) : null;
    const filmDir = pick?.dir ?? '';
    const filmCount = pick?.count ?? 0;
    const filmW = pick?.w ?? 1;
    const filmH = pick?.h ?? 1;
    let filmOn: boolean | null = null;
    const copies = Array.from(st.querySelectorAll<HTMLElement>('[data-win]')).map((c) => ({
      el: c,
      w: c.dataset.win!.split(',').map(Number),
    }));
    const imgs: HTMLImageElement[] = [];
    const fc = filmRef.current;
    const fctx = fc?.getContext('2d') ?? null;
    const filmImgs: HTMLImageElement[] = [];
    const tiny = document.createElement('canvas');
    tiny.width = 24;
    tiny.height = 40;
    const tctx = tiny.getContext('2d');
    const sharp = document.createElement('canvas');
    const sctx = sharp.getContext('2d');
    let filmCurrent = -1;
    const fsrc = (i: number) => `${filmDir}/${String(i).padStart(3, '0')}.webp`;
    const drawFilm = (i: number) => {
      if (!fc || !fctx || !filmCount || i === filmCurrent) return;
      let img: HTMLImageElement | null = null;
      for (let d = 0; d <= i && !img; d++) {
        const c = filmImgs[i - d];
        if (c?.complete && c.naturalWidth) img = c;
      }
      if (!img) return;
      // Remember the frame only once its own still is in, so it is drawn again when it arrives.
      filmCurrent = img === filmImgs[i] ? i : -1;
      const cw = fc.width;
      const ch = fc.height;
      // Soft fill: the frame squeezed into a tiny canvas and stretched back, which blurs it for free.
      if (tctx) {
        // Left and right halves come from the water at the frame's own edges, not the shell in the middle.
        const sw = img.naturalWidth * 0.1;
        const sh = img.naturalHeight;
        tctx.drawImage(img, 0, 0, sw, sh, 0, 0, tiny.width / 2, tiny.height);
        tctx.drawImage(img, img.naturalWidth - sw, 0, sw, sh, tiny.width / 2, 0, tiny.width / 2, tiny.height);
        fctx.imageSmoothingQuality = 'high';
        fctx.drawImage(tiny, 0, 0, cw, ch);
      }
      // The frame itself: cover, unless a portrait film is on a wide screen: then full height in the middle, its sides
      // feathered into the fill.
      const centred = wide && filmW < filmH;
      const k = centred ? ch / filmH : Math.max(cw / filmW, ch / filmH);
      const dw = Math.round(filmW * k);
      const dh = Math.round(filmH * k);
      if (!centred) {
        fctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
        return;
      }
      if (sharp.width !== dw || sharp.height !== dh) {
        sharp.width = dw;
        sharp.height = dh;
      }
      if (!sctx) return;
      sctx.globalCompositeOperation = 'source-over';
      sctx.clearRect(0, 0, dw, dh);
      sctx.drawImage(img, 0, 0, dw, dh);
      const g = sctx.createLinearGradient(0, 0, dw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.14, 'rgba(0,0,0,1)');
      g.addColorStop(0.86, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.globalCompositeOperation = 'destination-in';
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, dw, dh);
      fctx.drawImage(sharp, (cw - dw) / 2, (ch - dh) / 2);
    };
    const motes = Array.from({ length: 70 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 1.6 + 0.3,
      v: Math.random() * 0.00025 + 0.00008,
    }));
    let top = 0;
    let W = 0;
    let H = 0;
    let wide = true;
    let current = -1;
    let raf = 0;
    let visible = true;

    const measure = () => {
      if (filmCount) {
        // The hero starts at the very top of the page and runs under the header, which is hidden during the film.
        top = 0;
        el.style.marginTop = '0px';
        const off = el.getBoundingClientRect().top + window.scrollY;
        el.style.marginTop = `${-off}px`;
      } else {
        const head = document.querySelector('header');
        const pos = head ? getComputedStyle(head).position : '';
        top = head && (pos === 'sticky' || pos === 'fixed') ? head.offsetHeight : 0;
      }
      el.style.setProperty('--nh-top', `${top}px`);
      W = st.clientWidth;
      H = st.clientHeight;
      wide = W / H >= 0.9;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const base = wide ? Math.min(W * 0.36, H * 0.78) : W * 0.95;
      cv.style.width = `${base}px`;
      cv.style.height = `${(base * 880) / 720}px`;
      cv.width = Math.round(base * dpr);
      cv.height = Math.round(((base * 880) / 720) * dpr);
      mc.width = W;
      mc.height = H;
      if (fc) {
        fc.width = Math.round(W * Math.min(dpr, 1.5));
        fc.height = Math.round(H * Math.min(dpr, 1.5));
        filmCurrent = -1;
      }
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
    const drawMotes = (t: number) => {
      mctx.clearRect(0, 0, W, H);
      mctx.fillStyle = '#e9fbff';
      for (const m of motes) {
        const y = (((m.y - t * m.v) % 1) + 1) % 1;
        mctx.globalAlpha = 0.25 + m.r * 0.2;
        mctx.beginPath();
        mctx.arc(m.x * W + Math.sin(t / 900 + m.y * 9) * 6, y * H, m.r, 0, 7);
        mctx.fill();
      }
    };

    const frame = (t: number) => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const raw = still ? 0 : clamp((top - r.top) / Math.max(1, r.height - H));
      const p = filmCount ? toP(raw) : raw;

      // Backdrop: push into the surface, then dissolve into the depths.
      const sf = surfaceRef.current;
      const dp = depthRef.current;
      if (sf) {
        sf.style.transform = `scale(${lerp(1, 1.9, span(p, 0.1, 0.3))})`;
        sf.style.opacity = String(1 - span(p, 0.17, 0.3));
        sf.style.filter = `blur(${lerp(0, 6, span(p, 0.16, 0.3))}px)`;
      }
      if (filmCount) {
        const on = p < FILM_END;
        if (on !== filmOn) {
          filmOn = on;
          document.body.dataset.nhFilm = on ? 'on' : 'off';
          el.style.zIndex = on ? '50' : '1';
        }
      }
      if (fc && filmCount) {
        drawFilm(Math.round(clamp(p / 0.26) * (filmCount - 1)));
        fc.style.opacity = String(1 - span(p, 0.25, 0.33));
        fc.style.transform = `scale(${lerp(1, 1.12, span(p, 0.22, 0.33))})`;
        fc.style.filter = `blur(${lerp(0, 8, span(p, 0.25, 0.33))}px)`;
      }
      if (dp) {
        dp.style.opacity = String(filmCount ? span(p, 0.25, 0.33) : span(p, 0.17, 0.32));
        // Ends at full size with no transform: its photo is then pinned to the screen exactly like the sea below the hero
        // (.uw-bg), so the hero hands over to the rest of the page without a seam.
        const sc = lerp(1.35, 1, span(p, 0.17, 0.6));
        dp.style.transform = sc < 1.0005 ? 'none' : `scale(${sc})`;
      }
      if (shadeRef.current) shadeRef.current.style.opacity = String(1 - span(p, 0.93, 1));
      // The chapter rail and dots belong to the hero: gone before it hands over to the page.
      const keep = String(1 - span(p, 0.94, 0.99));
      if (railRef.current) railRef.current.style.opacity = keep;
      if (dots.current) dots.current.style.opacity = keep;
      mc.style.opacity = String(span(p, filmCount ? 0.28 : 0.22, 0.36));

      // Ring: on the surface → rises into open water → drifts with the chapters → beside the shop card.
      const side = wide
        ? lerp(0, -0.14, span(p, 0.25, 0.32)) +
          lerp(0, 0.3, span(p, 0.45, 0.52)) -
          lerp(0, 0.16, span(p, 0.64, 0.72)) -
          lerp(0, 0.14, span(p, 0.84, 0.92))
        : 0;
      // Starting point: the shell in the surface photo (object-fit: cover), or the middle of the drawn sea.
      let sx = W / 2;
      let sy = filmCount ? H * (wide ? 0.5 : 0.42) : H * 0.54;
      if (onShell) {
        const art = wide ? SHELL.wide : SHELL.tall;
        const k = Math.max(W / art.w, H / art.h);
        sx = W / 2 + (art.cx - 0.5) * art.w * k;
        sy = H / 2 + (art.cy - 0.5) * art.h * k;
      }
      const x = lerp(sx, W / 2, span(p, 0.1, 0.32)) + side * W;
      let y = lerp(sy, H * (wide ? 0.5 : 0.4), span(p, 0.1, 0.32));
      let scale =
        lerp(onShell ? 0.5 : 0.55, 0.78, span(p, 0.1, 0.32)) * lerp(1, 1.08, span(p, 0.66, 0.8)) * lerp(1, 0.9, span(p, 0.84, 0.92));
      if (!wide) {
        y = lerp(y, H * 0.27, span(p, 0.84, 0.92));
        scale *= lerp(1, 0.82, span(p, 0.84, 0.92));
      }
      const bob = still ? 0 : Math.sin(t / 1400) * 6 * span(p, 0.2, 0.3);
      if (filmCount) scale = Math.max(scale, lerp(1, 0.78, span(p, 0.26, 0.36)));
      cv.style.opacity = filmCount ? String(span(p, 0.26, 0.33)) : '1';
      cv.style.transform = `translate3d(${x - cv.offsetWidth / 2}px, ${y - cv.offsetHeight / 2 + bob}px, 0) scale(${scale})`;
      draw(Math.round(((p * 2) % 1) * (FRAMES - 1)));

      // Chapter copy.
      for (const c of copies) {
        const [a, bIn, d, e] = c.w;
        const o = p < a || p > e ? 0 : p < bIn ? (p - a) / (bIn - a) : p <= d ? 1 : 1 - (p - d) / (e - d);
        c.el.style.opacity = String(o);
        c.el.style.transform = `translate3d(0, ${(1 - o) * (p < bIn ? 24 : -24)}px, 0)`;
        c.el.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
      }

      // Rail and chapter dots.
      let ch = 0;
      MARKS.forEach((m, i) => {
        if (p >= m - 0.02) ch = i;
      });
      if (num.current) num.current.textContent = `0${ch + 1} / 05`;
      if (label.current) label.current.textContent = LABELS[ch];
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      dots.current?.querySelectorAll('button').forEach((btn, i) => btn.setAttribute('aria-current', String(i === ch)));
      if (!still && p > 0.2) drawMotes(t);
      if (!still && visible) raf = requestAnimationFrame(frame);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) kick();
    });
    io.observe(el);

    measure();
    if (filmCount && !still) {
      for (let i = 0; i < filmCount; i++) {
        const im = new Image();
        im.decoding = 'async';
        im.src = fsrc(i);
        if (i === 0) im.onload = kick;
        filmImgs[i] = im;
      }
    }
    const first = new Image();
    first.src = filmCount ? fsrc(0) : src(0);
    imgs[0] = new Image();
    imgs[0].src = src(0);
    first.onload = () => {
      setReady(true);
      kick();
      if (still) return;
      for (let i = 1; i < FRAMES; i++) {
        const im = new Image();
        im.decoding = 'async';
        im.src = src(i);
        imgs[i] = im;
      }
    };
    const safety = setTimeout(() => setReady(true), 2500);
    const onResize = () => {
      measure();
      kick();
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', kick, { passive: true });
    kick();
    return () => {
      clearTimeout(safety);
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', kick);
      delete document.body.dataset.nhFilm;
      el.style.zIndex = '';
      el.style.marginTop = '';
    };
  }, [onShell, filmKey]);

  return (
    <section
      ref={section}
      className={s.hero}
      style={film ? { height: `${100 + (FILM_SCREENS + RING_SCREENS) * 100}svh` } : undefined}
      aria-labelledby="hero-title"
    >
      <div ref={stage} className={s.stage}>
        <div className={`${s.veil} ${ready ? s.veilOpen : ''}`} aria-hidden="true">
          <b>SAHYADRI</b>
          <span />
        </div>

        <div className={s.world} aria-hidden="true">
          <div ref={surfaceRef} className={s.layer}>
            {film ? (
              <div className={s.sea} />
            ) : surface ? (
              <picture>
                {surface.tall && <source media="(max-aspect-ratio: 9/10)" srcSet={surface.tall} />}
                <img src={surface.wide} alt="" fetchPriority="high" decoding="async" />
              </picture>
            ) : (
              <div className={s.sea}>
                <i className={s.caustics} />
                <i className={`${s.caustics} ${s.causticsB}`} />
              </div>
            )}
          </div>
          <div ref={depthRef} className={`${s.layer} ${s.depthLayer}`}>
            {depth ? (
              <img src={depth} alt="" loading="lazy" decoding="async" />
            ) : (
              <div className={s.deep}>
                <i className={s.glow} />
                <i className={s.rays} />
                <i className={s.ripple} />
                <i className={s.floor} />
              </div>
            )}
          </div>
          {film && <canvas ref={filmRef} className={s.film} />}
          <canvas ref={motesRef} className={s.motes} />
          <div ref={shadeRef} className={s.shade} />
        </div>
        <canvas
          ref={ring}
          className={s.ring}
          style={tint ? { filter: `${tint} drop-shadow(0 22px 30px rgb(5 25 30 / 0.4))` } : undefined}
          role="img"
          aria-label={`Pearl ring in ${sel?.label?.toLowerCase() ?? 'yellow gold'}`}
        />

        {/* Chapter copy, faded in and out by the scroll (data-win: in-start, in-end, out-start, out-end). */}
        <div className={`${s.copy} ${s.left} ${s.heroCopy}`} data-win={film ? '0,0,0.03,0.08' : '0,0,0.10,0.17'}>
          <p className={s.eyebrow}>Born of the sea</p>
          <h1 id="hero-title" className={s.title}>
            An ocean,
            <br />
            held <em>close.</em>
          </h1>
          <div className={s.bottom}>
            <p className={s.intro}>
              Grown by pearl farmers.
              <br />
              Crafted into jewellery.
            </p>
            <Link className={`${s.pill} ${s.glass}`} href={collectionHref}>
              Explore the collection <span className={s.arrow} aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
        <div className={`${s.copy} ${s.right}`} data-win="0.25,0.30,0.40,0.45">
          <p className={s.eyebrow}>01 / The origin</p>
          <h2 className={s.h2}>
            Pearls begin
            <br />
            <em>with us.</em>
          </h2>
          <div className={s.rule} />
          <p className={s.text}>
            We are pearl farmers. We cultivate genuine pearls within living mussels through our own farming process. Every
            piece begins long before it becomes jewellery.
          </p>
          <Link className={`${s.pill} ${s.glass} ${s.cta}`} href="/our-farm">
            Discover our pearl farms <span className={s.arrow} aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className={`${s.copy} ${s.left}`} data-win="0.46,0.51,0.60,0.65">
          <p className={s.eyebrow}>02 / The journey</p>
          <h2 className={s.h2}>
            Two years
            <br />
            <em>in the making.</em>
          </h2>
          <p className={s.text}>
            Each pearl takes 2+ years to develop through a carefully managed cultivation journey. Patience, experience and
            care are part of every pearl we grow.
          </p>
          <div className={s.notes}>
            <div className={s.note}>
              <span>Pearl</span>
              <strong>Genuine cultured pearl</strong>
            </div>
            <div className={s.note}>
              <span>Nucleus</span>
              <strong>Mother-of-Pearl</strong>
            </div>
            <div className={s.note}>
              <span>Cultivation</span>
              <strong>2+ years</strong>
            </div>
          </div>
          <Link className={`${s.pill} ${s.glass} ${s.cta}`} href="/our-farm#process">
            Explore pearl farming <span className={s.arrow} aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className={`${s.copy} ${s.left}`} data-win="0.66,0.70,0.77,0.81">
          <p className={s.eyebrow}>03 / The craft</p>
          <h2 className={s.h2}>
            The art behind
            <br />
            <em>every pearl.</em>
          </h2>
          <div className={s.rule} />
          <p className={s.text}>
            From selected mussels and a Mother-of-Pearl nucleus to careful cultivation and harvest, every stage follows our
            pearl-farming SOPs.
          </p>
          <Link className={`${s.pill} ${s.glass} ${s.cta}`} href="/faq#pearl-farming">
            Discover our process <span className={s.arrow} aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className={`${s.copy} ${s.right} ${s.shopCopy}`} data-win="0.86,0.92,1.01,1.02">
          <div className={`${s.card} ${s.glass}`}>
            <p className={s.eyebrow}>Grown by us · Made to be yours</p>
            <h2 className={s.cardTitle}>Pearl crown ring</h2>
            <p className={s.text}>Cultured pearl in an open gold crown, made to order in your ring size.</p>
            <div className={s.price}>
              <span>{finishes && finishes.length > 1 ? 'Choose your gold' : 'Price'}</span>
              <strong>
                {!sel || sel.priceOnRequest || sel.pricePaise == null ? 'On request' : formatINR(sel.pricePaise)}
              </strong>
            </div>
            {finishes && finishes.length > 1 && (
              <div className={s.finishes} role="group" aria-label="Gold finish">
                {finishes.map((f) => (
                  <button key={f.id} type="button" aria-pressed={f.id === finishId} onClick={() => setFinishId(f.id)}>
                    {finishShort(f.label)}
                  </button>
                ))}
              </div>
            )}
            <Link className={s.add} href={sel ? `/product/${sel.slug}` : href}>
              Enquire about this ring <span className={s.arrow} aria-hidden="true">↗</span>
            </Link>
            <Link className={s.more} href={collectionHref}>
              Explore the collection <span aria-hidden="true">→</span>
            </Link>
            <p className={s.caption}>
              {sel ? `${sel.sku}${sel.label ? ` · ${sel.label}` : ''}` : 'SP-JRP-01'} · Made to order · Insured delivery
              across India
            </p>
          </div>
        </div>

        <div ref={dots} className={s.dots} role="group" aria-label="Chapters">
          {LABELS.map((l, i) => (
            <button key={l} type="button" aria-label={`0${i + 1}: ${l}`} aria-current={i === 0} onClick={() => goTo(i)}>
              <i />
            </button>
          ))}
        </div>
        <div ref={railRef} className={s.rail} aria-hidden="true">
          <span className={s.cue}>
            <b />
            <span ref={label}>Scroll to discover</span>
          </span>
          <span className={s.journey}>
            <span ref={num}>01 / 05</span>
            <span className={s.track}>
              <i ref={bar} />
            </span>
          </span>
        </div>
      </div>
    </section>
  );
}
