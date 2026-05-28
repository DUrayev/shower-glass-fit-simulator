# AI Agent Notes

This file preserves project context for future AI coding agents.

## Project Purpose

This is a local Vite + Three.js app for testing whether a shower glass panel can be brought into a small bathroom through a door opening and positioned vertically without hitting room boundaries.

The app is intentionally a geometric clearance simulator, not a full installation or structural engineering tool.

## Current Geometry

Use millimeters as scene units.

- Room width on door wall, `X`: `2750`
- Room depth from doorway inward, `Z`: `2820`
- Ceiling height, `Y`: `3000`
- Door opening: `700 W x 2300 H`
- Glass panel: `1700 W x 2990 H x 10 T`
- Final requested installation pose:
  - `X=520`
  - `Y=1500`
  - `Z=1950`
  - rotations `rx=0`, `ry=0`, `rz=0`

Coordinate conventions:

- `X`: left/right across the door wall
- `Y`: vertical height
- `Z`: depth from door into the room
- Door plane is at `Z=0`
- Room interior is `0 <= Z <= 2820`

## Rotation Details

The glass group uses Euler order `YXZ`:

```js
const ROTATION_ORDER = "YXZ";
glassGroup.rotation.order = ROTATION_ORDER;
```

This is deliberate. With ordinary `XYZ`, the default side-on poses around `Y=90°` made `X` and `Z` rotations feel like the same control due to gimbal lock. Do not casually revert this.

UI meaning:

- `Наклон X`: tilt forward/back
- `Разворот Y`: plan/top-view rotation
- `Завал Z`: roll left/right

## Collision Logic

Collision analysis lives in `src/main.js`.

Important functions:

- `getPoseVertices(pose)`
- `analyzeCollision(vertices, { mark })`
- `updateCollision()`
- `validateScenario()`

The collision model checks:

- left/right walls
- floor
- ceiling
- back wall
- front door plane, but only outside the door opening

Crossing the front plane is allowed only if every intersection point is inside the door opening rectangle:

- `-doorW / 2 <= x <= doorW / 2`
- `0 <= y <= doorH`

The code treats touching as valid within `EPS = 0.5`. Tight clearance is shown as warning-like amber, hard collision as red.

## Scenario Path

The delivery route is encoded in `scenarioKeyframes` in `src/main.js`.

Current path:

1. Start outside the room at `X=360, Y=1097, Z=-1600`, rotations `0, 80, 90`.
2. Enters through the `700 x 2300` door opening.
3. Moves around inside the room while rotating.
4. Reaches vertical.
5. Ends at the requested final pose `X=520, Y=1500, Z=1950`, rotations `0, 0, 0`.

The validator samples each segment between keyframes. At the time this file was written, the scenario reports:

```text
891 кадров без пересечений
```

If changing dimensions or keyframes, always reload the page and confirm that this number still reports zero conflict frames.

## Known Tight Clearances

With the current `2990 mm` glass height:

- final vertical pose has about `+5 mm` to floor and `+5 mm` to ceiling because `Y=1500` centers a `2990 mm` panel in a `3000 mm` room.
- final right side is also tight: `X=520` plus half glass width `850` reaches `X=1370`, while the wall is at `X=1375`, so about `5 mm` side clearance.

This is mathematically valid in the simulator, but physically very tight.

## Three.js Notes

Use:

```js
scene.add(transform.getHelper());
```

Do not use `scene.add(transform)` with the current Three.js version. It logs runtime errors because `TransformControls` itself is not the scene object; its helper is.

The app imports:

```js
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
```

## Development Workflow

Install and run:

```bash
npm install
npm run dev -- --port 5173
```

Verify:

```bash
npm run build
npm run build:pages
```

After frontend or Three.js changes, open or reload:

```text
http://127.0.0.1:5173/
```

Check:

- canvas renders nonblank
- scenario controls exist
- scenario status says zero conflict frames
- start pose matches the first scenario keyframe
- final button reaches the final requested pose
- browser console has no Three.js errors

## GitHub Pages Deployment

The project is hosted on GitHub Pages from the `gh-pages` branch.

Expected public URL:

```text
https://durayev.github.io/shower-glass-fit-simulator/
```

Deployment commands:

```bash
npm run build:pages
npm run deploy:pages
```

The `deploy:pages` script uses the `gh-pages` npm package to publish `dist` to the `gh-pages` branch.

Local development uses base `/`. GitHub Pages builds use:

```js
base: "/shower-glass-fit-simulator/"
```

via `GITHUB_PAGES=true`.

If Pages needs to be configured again, use:

```text
Settings -> Pages -> Build and deployment -> Source -> Deploy from a branch
Branch -> gh-pages
Folder -> / (root)
```

## UX Intent

Keep the app practical and dense. This is a work tool, not a landing page.

Useful future features:

- export/import scenario JSON
- editable keyframes from current pose
- clearance heatmap or minimum clearance report per segment
- side/top/front orthographic views
- packaging thickness toggle
- required safety margin setting, for example `10 mm`, `20 mm`, `50 mm`
- path optimizer or alternate route finder

When adding features, keep dimensions editable in the UI and keep collision reporting explicit.
