# TASK-01-01: Centralize Constants

## Objective

Create `src/core/Constants.ts` and move shared tuning values into it without changing behavior.

## Current Code To Review

- `src/game.ts`
- `src/fps-camera.ts`
- `src/terrain.ts`
- `src/weapon.ts`

## Constants To Add

```ts
export const PLAYER = {
  eyeHeight: 1.7,
  startPosition: { x: 0, y: 1.7, z: 8 },
  walkSpeed: 5.5,
  sprintSpeed: 9,
  groundAccelerate: 10,
  friction: 6,
  stopSpeed: 1,
  pitchLimitRadians: Math.PI / 2 - 0.02,
};

export const CAMERA = {
  fov: 70,
  near: 0.01,
  far: 5000,
  lookSensitivity: 0.002,
};

export const WORLD = {
  backgroundColor: 0xaeb7bd,
  terrainSize: 2000,
  terrainColor: 0x777d72,
};

export const WEAPONS = {
  ar23ModelUrl: '/assets/models/ar23_liberator_helldivers_2/scene.gltf',
  defaultWorldTargetSize: 4,
};
```

Use objects or flat constants, but keep names stable and descriptive.

## Xonotic Basis

Xonotic's movement code reads from shared movement variables. That makes later movement tuning possible without editing the movement algorithm. This task creates the same affordance for the prototype.

## Implementation Steps

1. Create `src/core/Constants.ts`.
2. Move `MODEL_URL` out of `src/game.ts`.
3. Replace `FpsCamera` default option literals with constants.
4. Replace `Terrain` default size/color literals with constants.
5. Keep constructor overrides working; constants are defaults, not hard locks.
6. Re-read touched files and check that no behavior changed accidentally.

## Acceptance Criteria

- `src/core/Constants.ts` exists.
- Existing camera, terrain, weapon, and renderer defaults are represented there.
- `npm run build` passes.
- Current runtime behavior should be visually unchanged.

## Validation

```bash
npm run build
```

