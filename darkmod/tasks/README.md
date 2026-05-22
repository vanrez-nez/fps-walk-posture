# Dark Mod Port Task Index

Use these tasks in order. Each phase is intended to build and remain usable before moving to the next one.

## Current Baseline

- `game.ts` creates the scene, renderer, Stats FPS panel, terrain, weapon, and `FpsCamera`.
- `fps-camera.ts` currently combines input, pointer lock, yaw/pitch, and direct movement.
- `terrain.ts` renders an infinite-looking plane only.
- `weapon.ts` loads and centers the GLTF model only.
- There is no `input.ts`, `player-physics.ts`, or `weapon-cycle.ts`.

## Recommended Order

1. `phase-01-foundation.md` - Add input and frame-state boundaries while preserving behavior.
2. `phase-02-player-physics.md` - Move walking into a Dark Mod-inspired kinematic controller.
3. `phase-03-camera.md` - Make camera composition consume player state and own bob/recoil view offsets.
4. `phase-04-weapon-positioning.md` - Convert `weapon.ts` into a first-person viewmodel presenter.
5. `phase-05-weapon-cycle-stubs.md` - Add compile-ready neutral weapon change-cycle stubs.
6. `phase-06-integration-verification.md` - Verify all phases together in build and browser.

## Cross-Phase Rules

- Keep `game.ts` as the only frame coordinator.
- Sample input once per frame and pass snapshots down.
- Do not let `fps-camera.ts` directly mutate player movement after phase 2.
- Do not let `weapon.ts` read keyboard/mouse input directly.
- Do not add Rapier or another physics engine.
- Run `npm run build` after every phase.
- Preserve the current Stats FPS meter and cursor hiding.

## Dark Mod Reference Checklist

Before implementing each phase, re-open these sections of `darkmod.md`:

- Frame pipeline for update order.
- FPS Camera Logic for yaw/pitch, bob, view offsets, and recoil composition.
- Walking and Movement Logic for `CmdScale`, `Accelerate`, `Friction`, `WalkMove`, `AirMove`, and `CheckJump`.
- Weapon Logic for `UpdateWeapon`, `PresentWeapon`, `CalculateViewWeaponPos`, `GunTurningOffset`, and `GunAcceleratingOffset`.
