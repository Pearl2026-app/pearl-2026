# The home hero film

The first section of the home page is a short film of the sea that plays as you scroll: an oyster floating on open
water opens, its pearl lifts out, and the camera follows it beneath the surface. The film is a sequence of still
frames, rendered in advance from a 3D scene and drawn to the page one by one as the visitor scrolls. That keeps it
smooth on any phone, with no 3D work in the browser.

| Piece | Where |
|---|---|
| The section, its words, chapters and fallbacks | `apps/web/components/cinematic/ocean-experience.tsx` |
| The frame player (loading order, scrubbing) | `apps/web/components/cinematic/film-player.ts` |
| The 3D scene the frames are rendered from | `apps/web/components/cinematic/ocean-scene.ts`, `oyster.ts` |
| The frames: 240 wide (1600×900) and 240 portrait (720×1280) | `apps/web/public/cinematic/film/` |
| The render script | `scripts/film/render.mjs` |

## Changing the film

1. Change the scene (camera path, timing, materials) in `ocean-scene.ts`.
2. Render the frames again: `node scripts/film/render.mjs` (both cuts, a few minutes on a laptop), or
   `node scripts/film/render.mjs wide` for one cut.
3. If the number of frames changes, update `FRAMES` in `ocean-experience.tsx` and in the script.

Frame *i* shows scroll progress *i* / 239. The words and chapter marks are timed on the same progress, in
`LINES` and `CHAPTERS` in `ocean-experience.tsx`.

Visitors who ask for reduced motion see two still frames (the first and the last) with the same words.
