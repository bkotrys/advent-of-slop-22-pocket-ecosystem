# Vaelis · Pocket ecosystem

[Explore Vaelis](https://bkotrys.github.io/advent-of-slop-22-pocket-ecosystem/) · [Advent of AI Slop, day 22](https://advent-of-slop.quesma.com/)

Drag to orbit, then pick a region. Pinch or scroll through the surface, understory, a single drop and the interior of a cell. Tap a creature or its portrait to add it to your field guide. A discovery at each of the four scales in one region earns an audience with its god in the Pantheon.

The three regions support 48 fictional species. Producers seed the next scale up. Grazers feed hunters. Wardens keep the hunt in check and depend on the court above them. In **Web of life** you can switch between the chain of command and the food web. Try switching off hunting in **World laws**, then watch the timeline. Restoring a law leaves lost species in the seed vault.

One local day takes five seconds. The simulation pauses in a hidden tab. The browser stores your discoveries, populations, favor and world laws locally. No account is needed. Press `?` for controls, `H` for a clear view and `M` for sound. Browsers without WebGL 2 get an illustrated atlas.

## How it was made

Built with GPT-6 in Codex. The planet uses custom shaders and the animals use jointed procedural geometry. TypeScript runs a deterministic population model at four steps per day. The ecology is fictional and designed for exploration.

Codex recorded **35,520,258 text tokens** for this entry from 06:31 to 08:32 UTC on 22 December 2026. Of the 35,412,658 input tokens, 35,007,105 were cached and 405,553 were uncached. Output accounted for 107,600 tokens. This snapshot includes repeated context reads and excludes later checks and image generation.

## Sources

- [Quesma's Advent template](https://github.com/QuesmaOrg/advent-of-slop-template) provides the calendar badge, sharing controls and Pages workflow.
- [Three.js](https://threejs.org/) renders the scenes. [Lucide](https://lucide.dev/) supplies the interface icons.
- The [original textures, horizons and field portraits](public/art/) were generated with [OpenAI image generation](https://openai.com/index/image-generation-api/) and packaged locally. [Art prompts](artwork.md) document each plate. The shared [preview](public/preview.png) is a 1200 × 630 browser screenshot.
- Fonts are served locally from Fontsource. [Fraunces](https://fontsource.org/fonts/fraunces), [DM Sans](https://fontsource.org/fonts/dm-sans) and [IBM Plex Mono](https://fontsource.org/fonts/ibm-plex-mono).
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
