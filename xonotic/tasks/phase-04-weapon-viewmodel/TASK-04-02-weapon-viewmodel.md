# TASK-04-02: Convert Weapon Loader To WeaponViewModel

## Objective

Port `src/weapon.ts` into `src/weapons/WeaponViewModel.ts` for first-person weapon mounting.

## Current Code To Review

- `src/weapon.ts`
- `src/game.ts` weapon instantiation and `loadWeapon`
- `FpsViewRig.weaponMount` from Phase 03

## Proposed API

```ts
export type WeaponViewModelOptions = {
  modelUrl: string;
  basePose: WeaponPose;
  targetSize?: number;
};

export class WeaponViewModel {
  readonly object: THREE.Group;
  load(): Promise<void>;
  applyPose(basePose: WeaponPose, offsets: WeaponPoseOffset[]): void;
  dispose(): void;
}
```

## Model Normalization

Adapt the existing `centerOnGround` logic, but change its intent:

- center the model around a stable local origin,
- scale it to a first-person target size,
- do not ground it to `y = 0` unless that visually helps the specific asset,
- apply the first-person base pose after normalization.

## Xonotic Basis

Xonotic distinguishes visual model origin, view offset, shot origin, and muzzle tags. This task handles only visual model origin and view offset. Shot origin and muzzle tags are future work.

## Implementation Steps

1. Create `WeaponViewModel`.
2. Move GLTF loading and mesh traversal from `Weapon`.
3. Reconsider shadows: first-person viewmodels often need either no world shadows or only `castShadow`. Pick the least visually disruptive option and document it.
4. Add `applyPose`.
5. Mount `weaponViewModel.object` under `FpsViewRig.weaponMount` during Game wiring.
6. Remove the old `lookAt(weapon.getCenter())` path once weapon is no longer world-space.

## Acceptance Criteria

- Weapon loads from the existing AR-23 GLTF URL.
- Weapon is parented to `weaponMount`.
- Weapon follows camera movement and rotation.
- `getCenter` is no longer needed for camera setup.
- Build passes.

## Validation

```bash
npm run build
```

Manual check after wiring:

- Look left/right/up/down and confirm weapon stays in first-person space.
- Walk and sprint and confirm weapon follows camera, not world position.

