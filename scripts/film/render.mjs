/* global process, window, Buffer, console */
// Renders the home hero film (apps/web/public/cinematic/film) from the live 3D scene.
//   node scripts/film/render.mjs            both cuts, 240 frames each
//   node scripts/film/render.mjs wide       one cut
// Needs Playwright with Chromium (pnpm dlx playwright install chromium) and esbuild (in the workspace).
// Frame i shows scroll progress i / (frames - 1) at scene time 4 + i * 0.05 s, so the water keeps moving.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const web = join(root, 'apps/web');
const require = createRequire(join(web, 'package.json'));
const FRAMES = 240;
const CUTS = { wide: [1600, 900], portrait: [720, 1280] };

const esbuild = require.resolve('esbuild/bin/esbuild', { paths: [root, web] });
execFileSync(process.execPath, [esbuild, join(here, 'entry.ts'), '--bundle', `--outfile=${join(here, 'bundle.js')}`,
  '--format=iife', `--alias:three=${dirname(require.resolve('three/package.json'))}`, '--log-level=warning'], { stdio: 'inherit' });

const { chromium } = require('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const cut of process.argv[2] ? [process.argv[2]] : Object.keys(CUTS)) {
  const [w, h] = CUTS[cut];
  const out = join(web, 'public/cinematic/film', cut);
  mkdirSync(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(pathToFileURL(join(here, 'index.html')).href);
  await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
  for (let i = 0; i < FRAMES; i++) {
    const url = await page.evaluate(([p, t]) => window.shot(p, t, 0.8), [i / (FRAMES - 1), 4 + i * 0.05]);
    writeFileSync(join(out, `${String(i).padStart(3, '0')}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    if (i % 40 === 0) console.log(cut, i);
  }
  await page.close();
}
await browser.close();
