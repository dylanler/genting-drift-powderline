# Genting Drift – Awana Midnight

A playable night drive in Vite, TypeScript and Three.js. The fictional 18.125 km ascent runs from Genting Sempah at 600 m to SkyAvenue at 1,760 m. The road follows a series of procedurally generated bends. The route and landmark positions are artistic interpretations.

![Chase camera on the way to Awana](public/awana-midnight.jpg)

## Run

Use Node.js 22.13 or later. Run `npm ci`, then `npm run dev`. Open the displayed address in a browser with WebGL 2 enabled. Audio begins muted.

| Input | Action |
| --- | --- |
| W / ↑ and S / ↓ | Accelerate and brake |
| A / ← and D / → | Steer |
| Space | Handbrake. Hold while steering at speed to drift. |
| X | Toggle Auto-Cruise |
| C | Cycle Chase, Bumper, Cinematic Drone and Replay Orbit |
| V | Cycle Dry Mist, Monsoon and Golden Subuh Dawn |
| M | Toggle engine, road ambience and synth music |
| H | Hide or restore the HUD |
| Esc or P | Pause or resume. The pause menu includes restart. |

Auto-Cruise starts immediately. Any driving key takes over. On touchscreens, switch off Auto-Cruise to show steering and pedal buttons. Drift through bends to build a combo. Hitting a guardrail resets it. Replay Orbit circles the live drive.

## Test and deploy

- `npm test` simulates the full climb, a slide and collision, and pausing and braking.
- `npm run build` type-checks the source and produces a static `dist` directory.
- `npm run preview` serves the production build locally.
- On Vercel use the Vite preset, `npm run build` and `dist`. No backend, keys or external services are needed.

## Artwork and rendering

The hatchback, road, props, SkyWay cabins and effects are made in code. The skyline, Chin Swee pagoda and distant mountains share an 8K panorama. The generated textures are checked in under `public`. To repaint them, run `python tools/scenery.py` and `python tools/textures.py` from the repository root with NumPy, Pillow and OpenCV installed. This is optional for building and playing.

The renderer uses procedural wet-road shading, depth-based mist, rain distortion, bloom and ACES filmic tone mapping. The scene starts at up to 2× device pixel ratio and a 4K pixel budget. Sustained slow frames reduce render resolution independently of the HUD.
