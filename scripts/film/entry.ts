// Browser entry for rendering the hero film: builds the live scene once and exposes one exact frame at a time.
import { createOceanScene } from '../../apps/web/components/cinematic/ocean-scene';

const c = document.getElementById('c') as HTMLCanvasElement;
const s = createOceanScene(c, { quality: 'high' });
(window as unknown as Record<string, unknown>).shot = (p: number, t: number, q: number) => {
  s.renderAt(p, t);
  return c.toDataURL('image/webp', q);
};
(window as unknown as Record<string, unknown>).ready = true;
