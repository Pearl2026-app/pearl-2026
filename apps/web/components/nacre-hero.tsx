'use client';
// Home hero in the NACRE style, as a five-chapter scroll journey: the signature ring resting on a sunlit sea, a dive
// below the surface, three chapters while the ring turns and drifts in open water, then a glass bubble and a shop
// card. The sea is drawn in CSS; pass `surface` / `depth` photos to use real imagery instead. The ring is drawn frame
// by frame from /public/nacre/ring (120 turntable stills, background removed). Reduced motion: the first chapter only.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import s from './nacre-hero.module.css';

const FRAMES = 120;
const src = (i: number) => `/nacre/ring/${String(i).padStart(3, '0')}.webp`;
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)));

const LABELS = ['Scroll to discover', 'The piece', 'The craft', 'Beneath the surface', 'Yours to wear'];
const MARKS = [0, 0.25, 0.46, 0.66, 0.86];
const FINISHES = ['Yellow', 'Rose', 'White'];
// Where the shell sits in the surface photos (fractions of the image).
const SHELL = { wide: { w: 1920, h: 1080, cx: 0.5, cy: 0.546 }, tall: { w: 1080, h: 1920, cx: 0.5, cy: 0.495 } };

export function NacreHero({
  href,
  surface,
  depth,
}: {
  href: string;
  /** Optional photos: the sea seen from above (16:9, plus 9:16 for phones), and the open water below. Without them
   *  both are drawn in CSS. With a surface photo the ring is placed on its centre object (a shell), as set in SHELL. */
  surface?: { wide: string; tall?: string };
  depth?: string;
}) {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const depthRef = useRef<HTMLDivElement>(null);
  const motesRef = useRef<HTMLCanvasElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLCanvasElement>(null);
  const num = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [finish, setFinish] = useState(0);
  const onShell = Boolean(surface);

  const goTo = (i: number) => {
    const el = section.current;
    const st = stage.current;
    if (!el || !st) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const headH = parseFloat(getComputedStyle(el).getPropertyValue('--nh-top')) || 0;
    window.scrollTo({ top: top - headH + MARKS[i] * (el.offsetHeight - st.clientHeight) + 2, behavior: 'smooth' });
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
    const copies = Array.from(st.querySelectorAll<HTMLElement>('[data-win]')).map((c) => ({
      el: c,
      w: c.dataset.win!.split(',').map(Number),
    }));
    const imgs: HTMLImageElement[] = [];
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
      const head = document.querySelector('header');
      const pos = head ? getComputedStyle(head).position : '';
      top = head && (pos === 'sticky' || pos === 'fixed') ? head.offsetHeight : 0;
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
      const p = still ? 0 : clamp((top - r.top) / Math.max(1, r.height - H));

      // Backdrop: push into the surface, then dissolve into the depths.
      const sf = surfaceRef.current;
      const dp = depthRef.current;
      if (sf) {
        sf.style.transform = `scale(${lerp(1, 1.9, span(p, 0.1, 0.3))})`;
        sf.style.opacity = String(1 - span(p, 0.17, 0.3));
        sf.style.filter = `blur(${lerp(0, 6, span(p, 0.16, 0.3))}px)`;
      }
      if (dp) {
        dp.style.opacity = String(span(p, 0.17, 0.32));
        dp.style.transform = `scale(${lerp(1.35, 1, span(p, 0.17, 0.5))}) translateY(${lerp(0, -4, span(p, 0.5, 1))}%)`;
      }
      mc.style.opacity = String(span(p, 0.22, 0.36));

      // Ring: on the surface → rises into open water → drifts with the chapters → into the bubble.
      const side = wide
        ? lerp(0, -0.14, span(p, 0.25, 0.32)) +
          lerp(0, 0.3, span(p, 0.45, 0.52)) -
          lerp(0, 0.16, span(p, 0.64, 0.72)) -
          lerp(0, 0.14, span(p, 0.84, 0.92))
        : 0;
      // Starting point: the shell in the surface photo (object-fit: cover), or the middle of the drawn sea.
      let sx = W / 2;
      let sy = H * 0.54;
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
      cv.style.transform = `translate3d(${x - cv.offsetWidth / 2}px, ${y - cv.offsetHeight / 2 + bob}px, 0) scale(${scale})`;
      draw(Math.round(((p * 2) % 1) * (FRAMES - 1)));

      // Glass bubble around the ring at the boutique.
      const bp = span(p, 0.84, 0.93);
      const b = bubble.current;
      if (b) {
        const bw = cv.offsetWidth * scale * 1.35;
        const bh = bw * 0.62;
        b.style.width = `${bw}px`;
        b.style.height = `${bh}px`;
        b.style.transform = `translate3d(${x - bw / 2}px, ${y - bh / 2 + bob}px, 0) scale(${lerp(0.6, 1, bp)})`;
        b.style.opacity = String(bp);
      }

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
    const first = new Image();
    first.src = src(0);
    imgs[0] = first;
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
    };
  }, [onShell]);

  return (
    <section ref={section} className={s.hero} aria-labelledby="hero-title">
      <div ref={stage} className={s.stage}>
        <div className={`${s.veil} ${ready ? s.veilOpen : ''}`} aria-hidden="true">
          <b>SAHYADRI</b>
          <span />
        </div>

        <div className={s.world} aria-hidden="true">
          <div ref={surfaceRef} className={s.layer}>
            {surface ? (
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
          <canvas ref={motesRef} className={s.motes} />
          <div className={s.shade} />
          <div ref={bubble} className={s.bubble} />
        </div>
        <canvas ref={ring} className={s.ring} role="img" aria-label="Pearl ring in yellow gold" />

        {/* Chapter copy, faded in and out by the scroll (data-win: in-start, in-end, out-start, out-end). */}
        <div className={`${s.copy} ${s.left} ${s.heroCopy}`} data-win="0,0,0.10,0.17">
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
            <Link className={`${s.pill} ${s.glass}`} href={href}>
              Discover the ring <span className={s.arrow} aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
        <div className={`${s.copy} ${s.right}`} data-win="0.25,0.30,0.40,0.45">
          <p className={s.eyebrow}>01 / The piece</p>
          <h2 className={s.h2}>
            The sea,
            <br />
            <em>made to wear.</em>
          </h2>
          <div className={s.rule} />
          <p className={s.text}>
            One cultured pearl, held in an open crown of gold. A piece that carries the feeling of the sea long after you
            leave it.
          </p>
        </div>
        <div className={`${s.copy} ${s.left}`} data-win="0.46,0.51,0.60,0.65">
          <p className={s.eyebrow}>02 / The craft</p>
          <h2 className={s.h2}>
            Light on pearl.
            <br />
            <em>Gold around it.</em>
          </h2>
          <p className={s.text}>An open filigree crown lets the light reach the pearl from every side.</p>
          <div className={s.notes}>
            <div className={s.note}>
              <span>Pearl</span>
              <strong>Cultured, hand-matched</strong>
            </div>
            <div className={s.note}>
              <span>Setting</span>
              <strong>Open filigree crown</strong>
            </div>
            <div className={s.note}>
              <span>Finish</span>
              <strong>Yellow, rose or white gold</strong>
            </div>
          </div>
        </div>
        <div className={`${s.copy} ${s.left}`} data-win="0.66,0.70,0.77,0.81">
          <p className={s.eyebrow}>03 / Beneath the surface</p>
          <h2 className={s.h2}>
            Let the world
            <br />
            <em>fall quiet.</em>
          </h2>
          <div className={s.rule} />
          <p className={s.text}>
            A moment of stillness.
            <br />
            An ocean of your own.
          </p>
        </div>
        <div className={`${s.copy} ${s.right} ${s.shopCopy}`} data-win="0.86,0.92,1.01,1.02">
          <div className={`${s.card} ${s.glass}`}>
            <p className={s.eyebrow}>The Signature Collection</p>
            <h2 className={s.cardTitle}>Pearl crown ring</h2>
            <p className={s.text}>Cultured pearl in an open gold crown, made to order in your ring size.</p>
            <div className={s.price}>
              <span>Choose your gold</span>
              <strong>On request</strong>
            </div>
            <div className={s.finishes} role="group" aria-label="Gold finish">
              {FINISHES.map((f, i) => (
                <button key={f} type="button" aria-pressed={finish === i} onClick={() => setFinish(i)}>
                  {f}
                </button>
              ))}
            </div>
            <Link className={s.add} href={href}>
              Enquire about this ring <span className={s.arrow} aria-hidden="true">↗</span>
            </Link>
            <p className={s.caption}>SP-JRP-01 · Made to order · Insured delivery across India</p>
          </div>
        </div>

        <div ref={dots} className={s.dots} role="group" aria-label="Chapters">
          {LABELS.map((l, i) => (
            <button key={l} type="button" aria-label={`0${i + 1}: ${l}`} aria-current={i === 0} onClick={() => goTo(i)}>
              <i />
            </button>
          ))}
        </div>
        <div className={s.rail} aria-hidden="true">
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
