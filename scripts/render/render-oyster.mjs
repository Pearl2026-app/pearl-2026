import { chromium } from '/home/claude/rb/node_modules/.pnpm/playwright-core@1.64.0/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const [,, out, ...frames] = process.argv;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
const pg = await b.newPage({ viewport: { width: 960, height: 800 } });
pg.on('pageerror', (e) => console.log('err:', e.message)); pg.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()));
await pg.goto('file:///tmp/oys/run.html');
await pg.evaluate(() => { window.S = window.build(document.getElementById('c'), { w: 960, h: 800 }); });
for (const f of frames) {
  const t0 = Date.now();
  const url = await pg.evaluate((i) => window.S.frame(+i, 120), f);
  fs.writeFileSync(`${out}${String(f).padStart(3, '0')}.webp`, Buffer.from(url.split(',')[1], 'base64'));
  console.log('frame', f, Date.now() - t0, 'ms');
}
await pg.screenshot({ path: out + 'page.png' });
await b.close();
