# TASK-00-01: Codebase Audit

## Objective

Document what each existing source file currently owns and identify the exact responsibilities that must move during the port.

## Current Code To Review

- `src/game.ts`
- `src/fps-camera.ts`
- `src/weapon.ts`
- `src/terrain.ts`
- `src/main.ts`
- `package.json`

## Xonotic Basis

`xonotic.md` separates responsibilities that are currently combined here:

- Input becomes a user command.
- Player movement consumes that command.
- Camera origin comes from player origin plus view height.
- Weapon viewmodel is updated from the current view and player velocity.
- Render happens after movement, camera, and viewmodel updates.

## Findings To Capture

Record these facts in implementation notes before editing:

- `Game` currently creates `FpsCamera`, `Terrain`, and `Weapon` directly.
- `Game.animate` calls only `fpsCamera.update(delta)` before rendering.
- `FpsCamera` stores pressed keys and mouse state internally.
- `FpsCamera.update` performs immediate yaw-relative movement.
- `Weapon.load` normalizes the GLTF as a ground/world object.
- `Game.loadWeapon` calls `fpsCamera.lookAt(weapon.getCenter())`, which will become invalid once weapon is mounted under the camera.

## Output

Create or update an implementation note in this directory if needed. The note should list:

- existing owner of each behavior,
- new target owner,
- files that must be changed,
- validation needed after each move.

## Acceptance Criteria

- Every current source file has a documented responsibility.
- Every responsibility to be moved has a destination module.
- Known behavior changes are explicitly called out.

## Validation

No build is required for this audit-only task, but run this before beginning implementation:

```bash
npm run build
```

