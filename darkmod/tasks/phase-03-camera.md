# Phase 03 - FPS Camera Composition

## Goal

Refactor `fps-camera.ts` into a Dark Mod-style view composer. It should own yaw/pitch, pitch clamping, eye origin, view bob, landing dip, and recoil angle offsets, while consuming `InputSnapshot` and `PlayerFrameState` from the coordinator.

## Current Repo State

- `fps-camera.ts` currently binds input events, moves its object, and rotates camera pitch/yaw.
- After phases 1 and 2, input should be in `input.ts`, movement should be in `player-physics.ts`, and `fps-camera.ts` should receive data.
- The scene already uses `this.scene.add(this.fpsCamera.object)` and renders with `fpsCamera.camera`.

## Relevant Dark Mod References

- `UpdateViewAngles`: central yaw/pitch authority with pitch clamp and continuous yaw.
- `GetEyePosition`: derives eye from physics position and eye height.
- `GetViewPos`: composes view angles, view bob, lean angles, and recoil offsets.
- `BobCycle`: derives view bob from horizontal velocity and movement state.
- `AngleOffset`: adds recoil or damage kick as a decaying angle offset.

## Target Interfaces

Refactor `src/fps-camera.ts` to expose:

```ts
export type FpsCameraOptions = {
  height?: number;
  lookSensitivity?: number;
  fov?: number;
  minPitch?: number;
  maxPitch?: number;
};

export type ViewFrameState = {
  origin: THREE.Vector3;
  quaternion: THREE.Quaternion;
  yaw: number;
  pitch: number;
  viewBobOffset: THREE.Vector3;
  viewBobAngles: THREE.Euler;
  recoilAngles: THREE.Euler;
};

export class FpsCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly object: THREE.Object3D;
  update(delta: number, input: InputSnapshot, player: PlayerFrameState): ViewFrameState;
  resize(width: number, height: number): void;
  lookAt(target: THREE.Vector3): void;
  addRecoil(angles: THREE.Euler, duration: number): void;
  getViewFrame(target?: ViewFrameState): ViewFrameState;
}
```

Defaults:

- `fov`: 70
- `height`: 1.7
- `lookSensitivity`: 0.002
- `minPitch`: `-Math.PI / 2 + 0.02`
- `maxPitch`: `Math.PI / 2 - 0.02`
- `viewBobVerticalScale`: 0.045
- `viewBobPitchScale`: 0.018
- `viewBobRollScale`: 0.012
- landing dip max: 0.09 units

## Implementation Steps

1. Remove DOM input binding from `fps-camera.ts`. `dispose()` should become unnecessary or only handle camera-owned resources; `InputController.dispose()` handles listeners.
2. Store `yaw` and `pitch` as numeric fields.
3. In `update`, apply:
   - `yaw -= input.lookX * lookSensitivity`
   - `pitch = clamp(pitch - input.lookY * lookSensitivity, minPitch, maxPitch)`
4. Compose view bob from `PlayerFrameState`:
   - vertical offset from `player.bobSin * player.horizontalSpeed * viewBobVerticalScale`, capped to a small value.
   - pitch bob from `player.bobSin * viewBobPitchScale`.
   - roll bob alternates sign from bob phase half-cycle.
5. Compose landing dip:
   - subtract from Y using `player.landingImpulse * landingDipMax`.
   - rely on `PlayerPhysics` to decay the impulse.
6. Compose recoil:
   - `addRecoil` stores start angles, duration, elapsed time.
   - `update` decays recoil quadratically, mirroring Dark Mod `AngleOffset`.
   - For this phase, no gameplay system must call recoil yet; the API should be ready for weapon fire later.
7. Set `object.position` to `player.position + viewBobOffset + landingDip`.
8. Set `object.rotation.y = yaw`; set child `camera.rotation.x = pitch + viewBobPitch + recoilPitch`; apply roll to `camera.rotation.z`.
9. Populate and return `ViewFrameState` after `camera.updateMatrixWorld()`.
10. Keep `lookAt(target)` for initial model alignment, but have it update stored `yaw` and `pitch`, not private DOM movement state.

## Edge Cases

- Avoid scaling font or UI. This phase only touches Three.js transforms.
- Keep yaw unbounded; do not modulo every frame unless precision becomes a real issue.
- If `player.horizontalSpeed` is almost zero, bob should ease or reset cleanly.
- Recoil should not permanently bias pitch after its timer ends.
- Resize behavior must stay unchanged.

## Acceptance Checks

- `npm run build` passes.
- Mouse look still works through `InputController` snapshots.
- Pitch clamps at the same limits as before.
- The camera follows `PlayerPhysics.position` instead of moving itself.
- View bob appears during grounded movement and stops while idle/airborne.
- Landing after a jump creates a small dip and return.
- Existing `lookAt(this.weapon.getCenter())` still points toward the loaded model at startup.
