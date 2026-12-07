// Plays a pre-rendered film as you scroll: a numbered image sequence drawn to a canvas, the frame chosen from scroll
// progress. Frames load coarse to fine (every 16th, then every 8th, …), so the whole film can be scrubbed almost at
// once and fills in while you watch; until a frame arrives, the nearest loaded one stands in. Phones in portrait get
// their own, taller cut. Implements the same interface as the live scenes, so useCinematic drives it unchanged.

export interface FilmOptions {
  /** Folder that holds `wide/` and `portrait/`, each with 000.webp … */
  base: string;
  frames: number;
  /** Called after each draw with the progress actually shown (0–1). */
  onFrame?: (progress: number) => void;
}

export function createFilmPlayer(canvas: HTMLCanvasElement, opts: FilmOptions) {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const N = opts.frames;
  const cut = () => (innerWidth <= 900 && innerHeight > innerWidth ? 'portrait' : 'wide');
  let set = cut();
  let images: Array<HTMLImageElement | null> = [];
  let queue: number[] = [];
  let active = 0;
  let alive = true;

  // Coarse to fine: the ends first, then every 16th frame, every 8th, … every frame.
  const order = (() => {
    const o: number[] = [0, N - 1];
    for (const step of [16, 8, 4, 2, 1]) for (let i = 0; i < N; i += step) if (!o.includes(i)) o.push(i);
    return o;
  })();

  let firstReady: () => void = () => {};
  const ready = new Promise<void>((r) => (firstReady = r));

  function load(i: number, forSet: string) {
    active++;
    const img = new Image();
    img.decoding = 'async';
    img.src = `${opts.base}/${forSet}/${String(i).padStart(3, '0')}.webp`;
    img
      .decode()
      .then(() => {
        if (!alive || forSet !== set) return;
        images[i] = img;
        if (i === 0) firstReady();
        if (Math.abs(i - Math.round(shown * (N - 1))) < 24) dirty = true;
        if (running) wake();
      })
      .catch(() => {})
      .finally(() => {
        active--;
        pump();
      });
  }
  function pump() {
    while (alive && active < 6 && queue.length) {
      const i = queue.shift()!;
      if (!images[i]) load(i, set);
    }
  }
  /** Frames near the current position jump the queue. */
  function prioritise() {
    const c = Math.round(target * (N - 1));
    const near: number[] = [];
    for (let d = 0; d <= 12; d++) for (const i of [c + d, c - d]) if (i >= 0 && i < N && !images[i]) near.push(i);
    queue = [...new Set([...near, ...queue])];
    pump();
  }
  function begin() {
    images = new Array(N).fill(null);
    queue = [...order];
    pump();
  }

  let width = 1,
    height = 1;
  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(r.width * dpr));
    height = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const s = cut();
    if (s !== set) {
      set = s;
      begin();
    }
    dirty = true;
    wake();
  }

  /** The loaded frame nearest to i. */
  function nearest(i: number) {
    for (let d = 0; d < N; d++) {
      if (i + d < N && images[i + d]) return images[i + d];
      if (i - d >= 0 && images[i - d]) return images[i - d];
    }
    return null;
  }

  let target = 0,
    shown = 0,
    drawnIndex = -1,
    dirty = true,
    running = false,
    raf = 0,
    last = 0;
  function draw() {
    const i = Math.round(shown * (N - 1));
    const img = images[i] ?? nearest(i);
    if (!img) return;
    if (i === drawnIndex && !dirty && images[i]) return;
    // Cover the canvas, centred.
    const k = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * k,
      h = img.naturalHeight * k;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
    drawnIndex = images[i] ? i : -1;
    dirty = false;
  }
  function tick(now: number) {
    raf = 0;
    if (!running) return;
    const dt = last ? Math.min(now - last, 50) : 16.7;
    last = now;
    // A short, soft follow: scrubbing feels weighted, never laggy.
    shown += (target - shown) * (1 - Math.exp(-dt / 110));
    if (Math.abs(target - shown) < 1e-4) shown = target;
    draw();
    opts.onFrame?.(shown);
    if (shown !== target || dirty) wake();
    else last = 0;
  }
  function wake() {
    if (!raf && running) raf = requestAnimationFrame(tick);
  }

  begin();

  const api = {
    ready,
    setProgress(p: number) {
      target = Math.min(1, Math.max(0, p));
      prioritise();
      wake();
    },
    jump(p: number) {
      target = shown = Math.min(1, Math.max(0, p));
      prioritise();
      dirty = true;
      wake();
    },
    resize,
    start() {
      if (running) return;
      running = true;
      resize();
      wake();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    },
    dispose() {
      alive = false;
      api.stop();
      images = [];
      queue = [];
    },
  };
  return api;
}
