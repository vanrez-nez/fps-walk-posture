# Phase 01: Foundation

This phase adds shared constants, events, and game state types. It should be behavior-preserving.

## Xonotic Basis

Xonotic uses movement variables such as `PHYS_ACCELERATE`, `PHYS_FRICTION`, `PHYS_MAXSPEED`, and `PHYS_STEPHEIGHT`. This project should centralize equivalent tuning in `Constants.ts` instead of scattering numbers through the movement and camera modules.

## Current Code Constraints

Hardcoded values currently live in:

- `src/game.ts`: background color, renderer pixel ratio cap, light colors/intensities, shadow map size, model URL.
- `src/fps-camera.ts`: height, sensitivity, sprint speed, walk speed, FOV, near/far planes, start position, pitch clamp.
- `src/terrain.ts`: plane size, material color, roughness.
- `src/weapon.ts`: default target size.

## Tasks

- `TASK-01-01-constants.md`
- `TASK-01-02-game-state-events.md`
- `TASK-01-03-folder-scaffold.md`

## Phase Done Criteria

- Constants exist and are imported where practical.
- Game state and events exist as stubs without forcing a large event-driven rewrite.
- Folder structure exists for upcoming modules.
- Build still passes.

