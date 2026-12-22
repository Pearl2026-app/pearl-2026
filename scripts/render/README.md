# Oyster frames for the home hero

`oyster-scene.ts` is the three.js scene (procedural oyster half-shell + pearl, studio lighting) that produced
`apps/web/public/nacre/oyster/000–119.webp` (960×800, transparent, one full 360° turn).

To re-render after changing the scene (needs Chrome):

```
cd apps/web
npx esbuild ../../scripts/render/oyster-scene.ts --bundle --format=iife --outfile=/tmp/oys/b.js
# /tmp/oys/run.html loads b.js into a 960×800 canvas; then:
node ../../scripts/render/render-oyster.mjs public/nacre/oyster/ $(seq 0 119)
```
