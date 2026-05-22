# TASK-03-01: Create PlayerState And PlayerController

## Objective

Create the player state container and controller that consume `InputCommand`.

## Files To Create

- `src/player/PlayerState.ts`
- `src/player/PlayerController.ts`

## Proposed `PlayerState`

```ts
export type PlayerState = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  pitch: number;
  eyeHeight: number;
  grounded: boolean;
  sprinting: boolean;
};
```

Use a factory function to avoid sharing `Vector3` instances:

```ts
export function createPlayerState(): PlayerState;
```

## Proposed `PlayerController`

```ts
export class PlayerController {
  readonly state: PlayerState;
  update(command: InputCommand): void;
}
```

The controller should:

- apply look deltas to yaw and pitch,
- clamp pitch,
- mark sprinting from command state,
- delegate position/velocity changes to `PlayerMovement`.

## Xonotic Basis

Xonotic derives base camera angles from input and then applies first-person modifiers. This controller owns the base yaw/pitch only. Recoil, death tilt, zoom, and idle sway are not part of this pass.

## Current Code To Review

- `FpsCamera.rotate`
- `FpsCamera.update`
- `FpsCamera.lookAt`

`lookAt` should not be needed for the new FPS path because the camera should start from player yaw/pitch, not from the weapon's world center.

## Acceptance Criteria

- Player yaw/pitch can be updated without a Three.js camera.
- Pitch clamp matches the current clamp.
- Player state can be inspected by movement, view rig, and weapon systems.

## Validation

```bash
npm run build
```

