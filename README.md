# Vaelis · Pocket ecosystem

[Explore Vaelis](https://bkotrys.github.io/advent-of-slop-22-pocket-ecosystem/) · [Advent of AI Slop, day 22](https://advent-of-slop.quesma.com/)

You arrive in the forest. The creature under your feet carries a smaller ecosystem of its own.

| To explore | Use |
| --- | --- |
| Look around | Drag the view |
| Move | Tap the ground, hold to walk ahead, or use WASD and the arrow keys |
| Fly | E to rise, Q to descend, Shift to hurry |
| Follow a creature | Tap it once. Drag to let go |
| Go deeper | Tap the creature again, spread two fingers, scroll in, or press Enter |
| Go back | Pinch, scroll out, use Escape or right-click. Far enough out you can turn the whole planet |
| Visit another region | Travel past the horizon, pick it from orbit or press 1 to 3 |
| Return to the clearing | C |
| Pause time | Space |
| Sound | M to toggle. Starts silent |

The three regions support 48 fictional species across four scales. A grazer's plates, a flower's filaments, a hunter's wings and a warden's brood shelter different landscapes. Touch a creature to scatter pollen. Follow the little swarm and see which animals respond. Nutrients reach progressively larger hosts and strengthen the local food web.

Each god commands a high sovereign. Its vassals keep the hunt in check. Get close to a creature at every scale in one region to call its god for 16 local days. Elyra boosts photosynthesis, Oryn relieves grazing pressure and Varkos halves predation. Look for streams of light carrying orders between them.

One local day takes five seconds. The simulation pauses in a hidden tab. The browser stores discoveries, nutrients, population and favor locally. WebGL 2 is required for the 3D world. Browsers without it get an illustrated atlas.

## How it was made

Built with GPT-6 in Codex. The planet uses custom shaders and the animals use jointed procedural geometry. TypeScript runs a deterministic population model at four steps per day. The ecology is fictional and designed for exploration.

Codex recorded **54,968,148 text tokens** for this entry from 06:31 to 09:06 UTC on 22 December 2026. Of the 54,804,117 input tokens, 54,214,057 were cached and 590,060 were uncached. Output accounted for 164,031 tokens. This snapshot includes repeated context reads and excludes later checks and image generation.

## Sources

- [Quesma's Advent template](https://github.com/QuesmaOrg/advent-of-slop-template) provides the calendar badge, sharing controls and Pages workflow.
- [Three.js](https://threejs.org/) renders the scenes.
- The [original textures, horizons and field portraits](public/art/) were generated with [OpenAI image generation](https://openai.com/index/image-generation-api/) and packaged locally. [Art prompts](artwork.md) document each plate. The shared [preview](public/preview.png) is a 1200 × 630 browser screenshot.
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
