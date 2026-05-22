# Phase 04 - Weapon Viewmodel Positioning

## Goal

Turn `weapon.ts` from a world-placed GLTF loader into a first-person weapon presenter. It should consume camera and player frame data and apply Dark Mod-inspired base offset, bob inheritance, turn lag, movement lag, landing dip, and recoil plumbing.

## Current Repo State

- `weapon.ts` loads the GLTF model, centers it, scales it to `targetSize`, and adds it directly to the world scene.
- The model is currently not parented to the camera and does not follow first-person view transforms.
- `game.ts` calls `this.scene.add(this.weapon.object)` and `fpsCamera.lookAt(this.weapon.getCenter())` after load.

## Relevant Dark Mod References

- `UpdateWeapon`: player owns weapon update and always calls `PresentWeapon`.
- `PresentWeapon`: copies first-person view origin/axis, applies view weapon positioning, hide offset, recoil, physics, visuals, and presentation.
- `CalculateViewWeaponPos`: starts from first-person view, then applies base gun position, acceleration lag, bob angles, turn lag, and landing drop.
- `GunTurningOffset`: averages recent view angles to produce weapon turn lag.
- `GunAcceleratingOffset`: uses recent movement acceleration with a cosine envelope.

## Target Interfaces

Extend `src/weapon.ts`:

```ts
export type WeaponOptions = {
  targetSize?: number;
  url: string;
  baseOffset?: THREE.Vector3;
  baseRotation?: THREE.Euler;
};

export type WeaponPresentationFrame = {
  view: ViewFrameState;
  playerVelocity: THREE.Vector3;
  playerAcceleration: THREE.Vector3;
  bobPhase: number;
  bobSin: number;
  lookDelta: THREE.Vector2;
  landingImpulse: number;
  recoil: {
    active: boolean;
    progress: number;
  };
};

export class Weapon {
  readonly object: THREE.Group;
  load(): Promise<void>;
  update(delta: number, frame: WeaponPresentationFrame, cycleOffset: WeaponCycleOffset): void;
  getCenter(target?: THREE.Vector3): THREE.Vector3;
}
```

Initial constants:

- `baseOffset`: `(0.38, -0.34, -0.78)` in camera local space.
- `baseRotation`: `(0, Math.PI, 0)` if the imported model points away from the camera; validate visually and adjust only if needed.
- turn lag scale: yaw `0.0017`, pitch `0.0012`
- movement lag scale: horizontal acceleration `0.008`
- bob position scale: vertical `0.035`, lateral `0.018`
- landing drop: `0.08 * landingImpulse`

## Implementation Steps

1. Keep GLTF loading and mesh shadow setup.
2. Replace `centerOnGround` with viewmodel normalization:
   - center model around its local bounds.
   - scale by `targetSize`.
   - do not force the model to world ground.
3. Keep `weapon.object` in the main scene for now, but set its world transform from `ViewFrameState` every frame:
   - `object.position = view.origin + cameraRight * offset.x + cameraUp * offset.y + cameraForward * offset.z`.
   - `object.quaternion = view.quaternion * localWeaponRotation`.
4. Add weapon bob:
   - lateral sway alternates from `sin(bobPhase)`.
   - vertical bob uses `bobSin`.
   - scale bob by horizontal speed indirectly from the player frame values passed in.
5. Add turn lag:
   - store a short history or low-pass value for look deltas.
   - rotate weapon opposite recent look direction, not the camera itself.
6. Add movement acceleration lag:
   - project `playerAcceleration` into camera right/forward axes.
   - offset weapon opposite acceleration.
7. Add landing drop:
   - offset down by `landingImpulse`.
8. Add neutral recoil plumbing:
   - consume `frame.recoil` but keep it neutral until weapon firing exists.
   - expose an internal method or placeholder fields so future `BeginAttack`/fire can add kick.
9. Apply `cycleOffset` last:
   - position += local cycle offset transformed by view axes.
   - rotation *= cycle offset rotation.
   - visible = `cycleOffset.visible`.
10. Update `game.ts` to call `weapon.update(delta, frame, weaponCycle.getPresentationOffset())` after camera update and before render.

## Edge Cases

- If the GLTF is not loaded yet, `update` should still set the root group transform without throwing.
- Weapon should never affect camera position or player physics.
- Weapon should remain visible after resize and pointer lock changes.
- Avoid clipping the model behind the near plane; tune base Z farther negative if needed.
- The model may be large; keep `targetSize` conservative until first-person framing is validated.

## Acceptance Checks

- `npm run build` passes.
- The weapon object follows camera yaw and pitch.
- Moving forward/back/sideways produces subtle bob/lag.
- Looking around produces subtle weapon lag without moving the camera.
- Jump landing produces a small downward weapon dip.
- GLTF loading still sets `app.dataset.modelLoaded = 'true'`.
- Existing crosshair and FPS meter remain visible.
