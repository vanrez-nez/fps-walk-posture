# TASK-03-03: Create FpsViewRig

## Objective

Replace camera ownership in `FpsCamera` with a view rig driven by `PlayerState`.

## File To Create

- `src/player/FpsViewRig.ts`

## Proposed Object Hierarchy

```txt
root
  camera
    weaponMount
```

The root position should match the player eye position. The camera should hold pitch. Yaw may be applied either to the root or by copying a quaternion from player yaw/pitch, but keep the hierarchy simple and explicit.

## Proposed API

```ts
export class FpsViewRig {
  readonly root: THREE.Object3D;
  readonly camera: THREE.PerspectiveCamera;
  readonly weaponMount: THREE.Group;

  updateFromPlayer(state: PlayerState): void;
  resize(width: number, height: number): void;
  dispose(): void;
}
```

## Xonotic Basis

The camera starts from local player origin plus view height. Camera bob may later modify view origin, but aim direction should remain from yaw/pitch. Weapon motion should be independent and applied to the weapon viewmodel.

## Current Code To Review

- `FpsCamera.constructor`
- `FpsCamera.resize`
- `FpsCamera.lookAt`
- `Game.scene.add(this.fpsCamera.object)`

## Implementation Steps

1. Create `FpsViewRig` with current FOV/near/far defaults from constants.
2. Set camera rotation order to `YXZ` or equivalent that safely separates yaw/pitch.
3. Add `weaponMount` under the camera.
4. In `updateFromPlayer`, set root position to player position plus eye height.
5. Apply yaw and pitch from `PlayerState`.
6. Do not bind input listeners in this class.

## Acceptance Criteria

- Camera can render from player state.
- `weaponMount` exists and follows camera movement and rotation.
- Resize behavior matches the old camera.
- No DOM event listeners exist in `FpsViewRig`.

## Validation

```bash
npm run build
```

