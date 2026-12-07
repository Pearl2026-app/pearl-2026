'use client';
// Shared wiring for the pinned 3D sections: decides whether the film can play, loads GSAP and the scene only on
// the client (and only near the viewport), feeds ScrollTrigger progress to the scene, and pauses rendering when
// the section is off screen.
import { useEffect, useRef, useState } from 'react';
import { qualityTier, supportsWebGL2 } from './device';

export type Mode = 'pending' | 'cinematic' | 'static';

interface Scene {
  setProgress: (p: number) => void;
  jump: (p: number) => void;
  resize: () => void;
  start: () => void;
  stop: () => void;
  dispose: () => void;
}

export function useCinematic<S extends Scene>(opts: {
  load: (canvas: HTMLCanvasElement, quality: 'high' | 'low') => Promise<S>;
  /** Called with raw scroll progress until the scene is running (then the scene's frames take over). */
  onScroll?: (p: number) => void;
  /** Start loading this far before the section reaches the screen. */
  eager?: boolean;
  /** False for scenes that do not need WebGL (a pre-rendered film). */
  webgl?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<S | null>(null);
  const [mode, setMode] = useState<Mode>('pending');
  const [ready, setReady] = useState(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const gl = optsRef.current.webgl === false || supportsWebGL2();
    setMode(reduce || !gl ? 'static' : 'cinematic');
  }, []);

  useEffect(() => {
    if (mode !== 'cinematic' || !root.current || !canvas.current) return;
    const el = root.current;
    const cv = canvas.current;
    let alive = true;
    let visible = false;
    let progress = 0;
    let kill: (() => void) | null = null;

    const boot = async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
      if (!alive) return;
      gsap.registerPlugin(ScrollTrigger);
      const st = ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          progress = self.progress;
          if (scene.current) scene.current.setProgress(progress);
          else optsRef.current.onScroll?.(progress);
        },
      });
      progress = st.progress;
      optsRef.current.onScroll?.(progress);
      kill = () => st.kill();
      try {
        const s = await optsRef.current.load(cv, qualityTier());
        if (!alive) return s.dispose();
        scene.current = s;
        s.jump(progress);
        if (visible) s.start();
        setReady(true);
      } catch (e) {
        console.warn('Cinematic scene unavailable, showing stills.', e);
        if (alive) setMode('static');
      }
    };

    let booted = false;
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible && !booted) {
          booted = true;
          void boot();
        }
        if (visible) scene.current?.start();
        else scene.current?.stop();
      },
      { rootMargin: optsRef.current.eager ? '0px' : '120% 0px' },
    );
    io.observe(el);
    const onResize = () => scene.current?.resize();
    window.addEventListener('resize', onResize);
    const onVis = () => (document.hidden ? scene.current?.stop() : visible && scene.current?.start());
    document.addEventListener('visibilitychange', onVis);
    const onLost = (ev: Event) => {
      ev.preventDefault();
      setMode('static');
    };
    cv.addEventListener('webglcontextlost', onLost);
    return () => {
      alive = false;
      io.disconnect();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
      cv.removeEventListener('webglcontextlost', onLost);
      kill?.();
      scene.current?.dispose();
      scene.current = null;
    };
  }, [mode]);

  return { root, canvas, scene, mode, ready };
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Fades in over [a, a+f] and out over [b-f, b]. */
export const windowed = (a: number, b: number, x: number, f = 0.03) =>
  smooth(a, a + f, x) * (1 - smooth(b - f, b, x));
