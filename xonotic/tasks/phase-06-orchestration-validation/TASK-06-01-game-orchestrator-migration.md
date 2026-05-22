# TASK-06-01: Migrate Game To Orchestrator

## Objective

Update `src/game.ts` so it coordinates systems instead of owning input, movement, camera, and weapon behavior directly.

## Current Code To Review

- `src/game.ts`
- `src/main.ts`
- any new modules from phases 01 through 05

## Target Game Construction

`Game` should construct:

- renderer,
- scene,
- lighting,
- terrain,
- input system,
- player controller,
- FPS view rig,
- weapon registry,
- weapon inventory,
- weapon cycle controller,
- weapon viewmodel,
- weapon pose layers.

## Target Frame Loop

```ts
const command = input.sample(delta);
player.update(command);
viewRig.updateFromPlayer(player.state);
weaponInventoryOrCycle.update(command, delta);
weaponPoseLayers.update({ playerState: player.state, delta });
weaponViewModel.applyPose(...);
renderer.render(scene, viewRig.camera);
input.endFrame();
```

## Migration Steps

1. Replace `FpsCamera` construction with `InputSystem`, `PlayerController`, and `FpsViewRig`.
2. Add `viewRig.root` to the scene.
3. Replace world-space `Weapon` with `WeaponViewModel` mounted under `viewRig.weaponMount`.
4. Remove `loadWeapon` logic that calls `fpsCamera.lookAt`.
5. Keep app dataset flags if they are useful for testing, but update their meaning if needed.
6. Keep Stats if desired; it is already present in the working tree.
7. Re-read `Game` after editing and check update order against this task.

## Xonotic Basis

This maps directly to the `CSQC_UpdateView` order from `xonotic.md`, simplified for a local-only prototype.

## Acceptance Criteria

- `Game.animate` has a clear command -> movement -> view -> weapon -> render order.
- `Game` does not manually mutate camera position except through `FpsViewRig`.
- `Game` does not manually aim at the weapon model.
- Weapon switch input is routed to inventory/cycle controller even if it has no visible effect yet.

## Validation

```bash
npm run build
```

Manual:

- Launch dev server.
- Confirm no console errors.
- Confirm camera renders immediately.
- Confirm model-loaded state updates after GLTF load.

