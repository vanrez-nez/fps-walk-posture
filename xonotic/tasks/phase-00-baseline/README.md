# Phase 00: Baseline And Guardrails

This phase documents the current implementation and prevents the port from becoming a speculative rewrite.

## Xonotic Basis

Use the frame pipeline described in `xonotic.md`:

```txt
input command -> predicted player -> CSQCPlayer_SetCamera -> CSQC_UpdateView -> viewmodel draw -> scene render -> HUD crosshair
```

For this project, "predicted player" becomes local `PlayerState` and local movement simulation. There is no networking or replay in this pass.

## Current Code Constraints

- `src/fps-camera.ts` owns too much: input, pointer lock, view angles, movement, and camera.
- `src/weapon.ts` treats the weapon as a world model and centers it on the ground.
- `src/game.ts` directly instantiates everything and runs the full frame pipeline.
- `src/terrain.ts` has no collision interface.

## Tasks

- `TASK-00-01-codebase-audit.md`
- `TASK-00-02-target-module-map.md`

## Phase Done Criteria

- The current behavior and migration risks are documented.
- The target module map is explicit enough to implement without guessing.
- No runtime source changes are required in this phase.

