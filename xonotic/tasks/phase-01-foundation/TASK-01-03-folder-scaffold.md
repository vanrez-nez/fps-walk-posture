# TASK-01-03: Create Folder Scaffold

## Objective

Create the target folders and minimal placeholder files only where needed for upcoming phases.

## Folders

```txt
src/core
src/input
src/player
src/weapons
src/world
src/assets
```

## Current Code To Review

Before moving files, review:

- `src/game.ts` imports `./fps-camera`, `./terrain`, and `./weapon`.
- `src/main.ts` imports `./game`.

## Implementation Guidance

- Do not move `Game` in this task.
- Do not move `terrain.ts`, `weapon.ts`, or `fps-camera.ts` yet unless the import changes are trivial and build verified.
- Prefer adding new modules first, then migrating ownership in later phases.

## Acceptance Criteria

- The folder scaffold exists.
- Existing app imports are untouched or intentionally updated.
- Build still passes.

## Validation

```bash
npm run build
```

