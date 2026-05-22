# Phase 03: Player Movement And FPS View

This phase moves walking and camera ownership out of the old `FpsCamera` class.

## Xonotic Basis

Use Xonotic's basic local path:

```txt
InputCommand -> player movement -> camera origin from player origin + view height
```

For this pass, keep only flat-ground walking with Quake/Xonotic-style friction and acceleration. Do not implement full tracebox collision, jumping, crouching, water, ladder, air control, or step-up/step-down yet.

## Current Code Constraints

`src/fps-camera.ts` already has usable yaw-relative movement:

- forward vector from yaw,
- right vector from yaw,
- normalized diagonal movement,
- walk/sprint speed,
- fixed eye height.

This phase should preserve that behavior while moving it behind `PlayerMovement` and `FpsViewRig`.

## Tasks

- `TASK-03-01-player-state-controller.md`
- `TASK-03-02-ground-movement.md`
- `TASK-03-03-fps-view-rig.md`
- `TASK-03-04-camera-effects-stub.md`

## Phase Done Criteria

- Player state owns position, velocity, yaw, pitch, grounded, and eye height.
- Movement consumes `InputCommand`.
- Camera is updated from player state.
- `FpsCamera` is either removed or reduced to a compatibility wrapper.

