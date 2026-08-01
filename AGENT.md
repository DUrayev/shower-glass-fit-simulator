# AI Agent Notes

## Purpose

This Vite + Three.js app is a universal geometric simulator for carrying a rectangular object through an opening into a rectangular room. It has no backend and must remain usable as a static GitHub Pages app.

The built-in default is the original shower-glass task and its validated 12-point route. Custom tasks are supplied as JSON v1 through the Editor tab.

## Source Map

- `src/main.js`: config model, Three.js scene, collision analysis, scenario interpolation, local persistence and UI events.
- `src/styles.css`: responsive application layout.
- `index.html`: UI structure.
- `config.schema.json`: formal config contract.
- `examples/task-template.json`: route-free task example.
- `vite.config.js`: local and GitHub Pages base paths.

## Coordinate System

All lengths and scene units are millimeters.

- `X`: left/right along the front wall; room center is `0`.
- `Y`: vertical; floor is `0`.
- `Z`: depth; the inner face of the front wall is `0`.
- Exterior space is at negative `Z`.
- The front wall occupies `-wallThickness <= Z <= 0`.
- Euler rotations are degrees in JSON and use order `YXZ` in Three.js.

Do not casually change `ROTATION_ORDER`. The `YXZ` order keeps the three rotation controls useful around side-on poses where the earlier `XYZ` implementation suffered gimbal-lock-like behavior.

## Config v1

Required top-level fields:

- `version`: must be `1`.
- `name`.
- `room`: `width`, `depth`, `height`, `wallThickness`.
- `opening`: `wall`, `width`, `height`, `offsetFromLeft`, `offsetFromFloor`.
- `object`: `name`, `width`, `height`, `thickness`.
- `startPose` and `goalPose`: `x`, `y`, `z`, `rx`, `ry`, `rz`.

Optional `scenario`:

- `name`.
- `durationMs`.
- `keyframes`: at least two entries containing `name`, optional `note`, and `pose`.

Config v1 only supports `opening.wall = "front"`. `offsetFromLeft` is measured from the room's left interior corner, not from `X=0`. `offsetFromFloor` permits raised openings.

`coordinateSystem` is included in exports for humans and agents but is informational; the parser regenerates it.

## Built-in Example

Default geometry:

- Room: `2750 W x 2820 D x 3000 H`.
- Wall thickness: `36`.
- Opening: `700 W x 2300 H`, centered (`offsetFromLeft=1025`), floor-level.
- Object: glass panel `1700 W x 2990 H x 10 T`.
- Start: `X=360, Y=1097, Z=-1600`, rotations `0, 80, 90`.
- Goal: `X=520, Y=1500, Z=1950`, rotations `0, 0, 0`.

The built-in route must report `891 кадров без пересечений`. The goal has roughly `5 mm` clearance to floor, ceiling and right wall.

## Collision Model

Collision analysis uses oriented bounding boxes from `three/examples/jsm/math/OBB.js`.

`rebuildRoom()` creates logical solid obstacles for:

- floor and ceiling;
- left, right and back walls;
- four front-wall sections around the opening.

Because the front sections are boxes with `wallThickness` depth, validation checks the full opening tunnel rather than only the plane at `Z=0`.

Core functions:

- `openingBounds()` converts opening offsets to world bounds.
- `getPoseVertices(pose)` creates transformed object vertices.
- `obbFromVertices(vertices)` creates the object OBB with the small `EPS` touching tolerance.
- `analyzeCollision(vertices, { mark })` returns current collisions and clearances.
- `validateScenario()` samples every keyframe segment.

Do not replace the OBB checks with global object AABB checks. Global AABBs incorrectly reject valid angled motion and exterior portions of an object.

## Adding an AI-Generated Route

1. Apply the user's JSON in the Editor tab.
2. Preserve all room, opening, object, start and goal dimensions.
3. Add a `scenario` with candidate keyframes; first and last keyframes should exactly match `startPose` and `goalPose`.
4. Paste/apply the updated JSON in the app.
5. Inspect the scenario validator and red control points.
6. Adjust intermediate poses until the validator reports zero conflict frames.
7. Test the animation and final pose visually.
8. Return/export the complete working JSON.

Quaternion slerp is used between keyframes. A set of individually valid endpoints is not enough; every interpolated segment must validate.

## UI and Persistence

- `Сценарий` is the default tab and preserves the original animated example.
- `Редактор` changes geometry and config metadata.
- `Новая задача без маршрута` removes only the optional scenario.
- Start/goal buttons can capture the current manual pose.
- Browser saves use `localStorage` key `carry-fit-simulator.configs.v1`.
- JSON copy/download/upload are entirely client-side.

Keep the UI dense, practical and responsive. The viewport must remain usable on desktop and mobile, and the Three.js canvas must not become blank or zero-sized.

## Verification

Run:

```bash
npm run build
npm run build:pages
```

Then verify at `http://127.0.0.1:5173/`:

- canvas is nonblank on desktop and mobile;
- browser console has no errors;
- default scenario reports 891 clear samples;
- Editor dimensions update both geometry and JSON;
- a route-free JSON applies at `startPose` and shows “маршрут не задан”;
- an imported off-center opening and non-default wall thickness render correctly;
- local save/load/delete works;
- restoring the shower example restores all geometry and the route.

## Deployment

Public URL:

```text
https://durayev.github.io/shower-glass-fit-simulator/
```

Publish with:

```bash
npm run deploy:pages
```

The command builds with `GITHUB_PAGES=true` and publishes `dist` to the `gh-pages` branch.
