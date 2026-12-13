# Kenangan MY · Pieceful Malaysia

Five illustrated Malaysian memories, a marble kopitiam table and a real-time jigsaw built with Vite, TypeScript and Three.js.

## Run

Use Node.js 22.12+ or Node.js 24. Install with `npm install` and start the local server with `npm run dev`. The command `npm run build` checks the TypeScript and writes the production site to `dist/`. Run `npm run preview` to try the build. Vercel can use the Vite preset, `npm run build` and the `dist` output directory. All runtime assets are local. The deployed site needs no keys or server functions.

## Play

- The first visit opens 2AM Mamak Rain with 16 of 24 pieces in place. Select the piece count and choose Chill, Classic or Master to start a whole puzzle. Master scatters some pieces in quarter turns.
- Drag to the correct spot or join matching neighbours away from the board. Right-click or press R over a piece to rotate. On touchscreens, tap a piece and then tap the floating rotate button.
- Select the photo for a larger reference. The memory title opens the collection and the arrows move between memories. Returning to a memory in the same session restores its board and elapsed time.
- Edges filters loose pieces. Ghost shows the faded image. Scatter mixes the loose pieces, while Tidy lines them up upright. Connected groups stay together.
- Auto-solve can be paused. The timer starts on play. The first gesture unlocks the synthesised Web Audio soundscape. The speaker button mutes it.

## Implementation

The piece generator uses shared cubic curves for mating edges and bevelled Three.js extrusions with continuous image coordinates. Resting pieces on software WebGL drivers use a cached render of the real meshes. Moving pieces retain live lighting and tilt. There is a flat canvas fallback for devices without WebGL 2.

The five compressed illustration files live in `public/puzzles/`. The surrounding objects, original frame inlay and procedural teak grain live in `public/scene/`. The `art-direction/` folder contains the generation prompts. Each puzzle combines `series.txt` with its own scene description. The images were made using the requested OpenAI CLI helper with `gpt-image-2.6-sunburst` and compressed to WebP. The project includes no generation credentials.
