# Vaelis · Pocket ecosystem

[Explore Vaelis](https://bkotrys.github.io/advent-of-slop-22-pocket-ecosystem/) · [Start in orbit](https://bkotrys.github.io/advent-of-slop-22-pocket-ecosystem/?view=orbit) · [Advent of AI Slop, day 22](https://advent-of-slop.quesma.com/)

Vaelis is a miniature island suspended in a thin atmosphere. An amber-winged visitor lands on a grazer’s nose. Follow its pollen trail into the folds of a living back. Even the visitor has a world of its own.

| To explore | Use |
| --- | --- |
| Look around | Drag the view |
| Move | Tap the ground, hold to walk ahead, or use WASD and the arrow keys |
| Fly | E to rise, Q to descend, Shift to hurry |
| Follow a creature | Tap a distant animal. Drag to let go |
| Reach the skin | Tap a nearby host, tap a distant host again after the camera follows it, zoom in, or press Enter |
| Explore a colony | Tap the skin to travel or a small resident to follow. Drag to orbit. Shift-drag, slide two fingers or use WASD to pan. Pinch or scroll to zoom |
| Leave the colony | Scroll or pinch out, double-tap, press Escape or Enter, or right-click |
| Visit another region | Walk towards the crystals or the embers. Scroll out for a view of the island, drag to turn it and tap a landing spot |
| Return to the clearing | C |
| Pause time | Space |
| Sound | M to toggle. Starts silent |

Look for the amber fans of the forest grazers, the branching gills of the herd under the ice arches and the spiral horns by the hot springs. Small glints on their backs mark the nurseries. Every selectable host on the island carries a colony. Across the three regions, 69 surface organisms, three visiting gods and the opening courier have 73 possible landing sites. Population and the visiting cycle determine which are present at any moment.

A blossom collects nectar under its petals. A hunter carries a narrow stream beneath hollow ribs. A warden shelters its young behind a crest, and a god carries a crown of orbiting eggs. Inside each colony are nine nurseries, each with four producers, five grazers, two hunters and a warden. A further 164 larvae swim the current, moving their fins and split tails in travelling waves. A pulse from a tap makes them scatter. The 108 residents are drawn from the twelve symbiont species of that region and share its population model. At this scale you can track the residents and approach their nests.

The three regions each support four large species and twelve symbionts. Each set of four has a producer, a grazer, a hunter and a warden. Approach the river to startle a shoal. Tap a creature to scatter pollen or touch a host’s skin to send a pulse through its colony. Watch the follicles between its scales release spores as the wave reaches them. Nutrients move up the food web.

Each god commands a high sovereign who relays orders to the other wardens. Watch the light move through the herd when they appear. Discover a surface creature and members of all three tiny communities in one region to attract a longer visit. With enough favor the god bestows a gift for 16 local days. Elyra boosts photosynthesis, Oryn relieves grazing pressure and Varkos halves predation.

From orbit the valley is flanked by glaciers and volcanic ridges. Four streams spill away from the broken shelf into the atmosphere. The ringed planet and its smaller neighbor are scenery. Drag to turn the island, then tap a slope or clearing to descend. The flight looks for a clear view near the point you chose.

One local day takes five seconds. The simulation pauses in a hidden tab. The browser stores discoveries, nutrients, population and favor locally. WebGL 2 is required for the 3D world. Browsers without it get an illustrated atlas.

## How it was made

Built with GPT-6 in Codex. The landscape and its inhabitants share a 3D scene. The camera follows an arc around the shoulder and lands on a patch of skin attached to the moving skeleton. Each of six host anatomies has a distinct channel and relief. A reproducible seed varies the vegetation and placement of the food web by individual. Root locations use the triangles of the rendered surface. Two depth passes let the camera resolve the pollen carried by a tiny airborne courier. Each of the six legs bends to meet the terrain. The visitor’s route connects two points on this same skeleton. The grazer blinks over a reflective cornea and unfurls ribbed fins beneath the canopy. A depth-aware shader changes focus as the distance to the subject changes. TypeScript runs a deterministic population model at four steps per day. The ecology is fictional and designed for exploration.

Codex recorded **167,541,144 text tokens** for this entry from 06:31 to 12:50 UTC on 22 December 2026. Of the 167,168,510 input tokens, 165,636,307 were cached and 1,532,203 were uncached. Output accounted for 372,634 tokens. This snapshot includes repeated context reads and excludes later checks and image generation.

## Sources

- [Quesma's Advent template](https://github.com/QuesmaOrg/advent-of-slop-template) provides the calendar badge, sharing controls and Pages workflow.
- [Three.js](https://threejs.org/) renders the scenes.
- The [original textures, horizons and field portraits](public/art/) were generated with [OpenAI image generation](https://openai.com/index/image-generation-api/) and packaged locally. [Art prompts](artwork.md) document each plate. The [wide](public/art/wake.webp) and [portrait](public/art/wake-tall.webp) first frames are screenshots of the scene, displayed while the GPU prepares the world. The shared [preview](public/preview.png) is a 1200 × 630 browser screenshot.
- Original ambience and chimes are synthesized on demand with the [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API). All species and lore are original. No external datasets or sound samples are used.

## Local development

Use the Node version in `.nvmrc` and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
pnpm preview
```

[GitHub Actions](.github/workflows/pages.yml) publishes the static Vite build on pushes to `main`. Set `VITE_SITE_URL` to the public site URL without a trailing slash when building a preview with social metadata.
