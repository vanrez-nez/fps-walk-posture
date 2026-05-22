# Xonotic-Inspired FPS Port Tasks

This directory breaks the FPS walking and weapon positioning port into implementation phases and specific tasks. The plan is based on `xonotic.md` and the current project shape:

- `src/game.ts` owns the renderer, scene, lighting, terrain, weapon, frame loop, resize handling, and stats panel.
- `src/fps-camera.ts` currently combines input listening, pointer lock, yaw/pitch, and player movement.
- `src/weapon.ts` currently loads one GLTF as a world-space object.
- `src/terrain.ts` is a static ground plane.
- `src/main.ts` boots `Game`.

The target design follows Xonotic's practical frame pipeline:

```txt
input command -> player movement -> camera/view update -> weapon viewmodel update -> render
```

The goal is not to port Xonotic wholesale. The goal is to preserve the useful boundaries: command-shaped input, yaw-only walking intent, player state as the camera source, separate camera and weapon motion layers, and weapon lifecycle states that can support future drop/raise/change animations.

## Phase Index

1. `phase-00-baseline`
   - Audit the current code and define migration guardrails.
   - Create the target module map before editing source.
2. `phase-01-foundation`
   - Add constants, event names, and game state types.
   - Prepare folder structure without changing behavior.
3. `phase-02-input`
   - Extract keyboard/mouse handling from `FpsCamera`.
   - Produce a Xonotic-style per-frame input command.
4. `phase-03-player-view`
   - Create player state, Quake/Xonotic-style ground movement, and the FPS view rig.
   - Keep camera source equal to player origin plus view height.
5. `phase-04-weapon-viewmodel`
   - Convert the current world-space weapon model into a first-person viewmodel.
   - Add base pose and procedural pose layer stubs.
6. `phase-05-weapon-cycle`
   - Add weapon definitions, inventory, lifecycle states, and no-op cycle controller.
   - Do not implement visible weapon change animation in this phase.
7. `phase-06-orchestration-validation`
   - Rewire `Game` as the orchestrator.
   - Validate build, cleanup, and basic runtime behavior.

## Global Implementation Rules

- Keep the app runnable after each phase.
- Prefer small commits or checkpoints per task.
- Do not implement firing, reloads, projectiles, true aim traces, full collision, jumping, crouching, or animated weapon cycling unless a later task explicitly asks for it.
- Use `npm run build` after every phase and after any cross-module refactor.
- Do a pre-change source review and post-change source review for each task. The current code is compact, so re-reading touched files is cheap and prevents speculative architecture.
- Keep Xonotic-inspired names where they clarify intent, but use TypeScript-friendly APIs.

## Expected End State

The initial completed port should have:

- `InputSystem` creating `InputCommand` snapshots.
- `PlayerController` and `PlayerMovement` owning position, velocity, yaw, pitch, and grounded state.
- `FpsViewRig` exposing the Three.js camera and a `weaponMount` parented under it.
- `WeaponViewModel` loading the existing AR-23 GLTF under the camera.
- `WeaponRegistry`, `WeaponInventory`, `WeaponLifecycleState`, and `WeaponCycleController` stubbed for later switching animations.
- `Game` coordinating update order instead of owning gameplay details directly.

