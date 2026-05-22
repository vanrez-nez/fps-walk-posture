# Phase 04: Weapon Viewmodel

This phase converts the current weapon model from a world object into a camera-mounted first-person viewmodel.

## Xonotic Basis

`xonotic.md` emphasizes that the weapon viewmodel is its own object. It is not the camera itself, and its follow/lean/bob offsets are separate from camera bob.

## Current Code Constraints

`src/weapon.ts` currently:

- loads the GLTF,
- enables shadows,
- centers the model on its bounding-box center,
- scales it to a target world size,
- moves it to ground level,
- exposes `getCenter` so the camera can look at it.

For first-person use, this model should instead be normalized for viewmodel placement and mounted under `FpsViewRig.weaponMount`.

## Tasks

- `TASK-04-01-weapon-pose-types.md`
- `TASK-04-02-weapon-viewmodel.md`
- `TASK-04-03-pose-layers-stub.md`

## Phase Done Criteria

- Weapon appears in the lower/right first-person view.
- Weapon no longer exists as a world-space target in the scene.
- Pose composition has extension points for velocity follow, angle lean, bob, recoil, and cycle offsets.

