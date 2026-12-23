# Oyster frames for the home hero

`pearl-scene.ts` renders the hero pearl (apps/web/public/nacre/pearl, 800×800, one full turn); `oyster-scene.ts` (no longer used) produced
`apps/web/public/nacre/oyster/000–119.webp` (960×800, transparent, one full 360° turn).

To re-render after changing the scene (needs Chrome):

```
cd apps/web
npx esbuild ../../scripts/render/oyster-scene.ts --bundle --format=iife --outfile=/tmp/oys/b.js
# /tmp/oys/run.html loads b.js into a 960×800 canvas; then:
node ../../scripts/render/render-oyster.mjs public/nacre/oyster/ $(seq 0 119)
```
