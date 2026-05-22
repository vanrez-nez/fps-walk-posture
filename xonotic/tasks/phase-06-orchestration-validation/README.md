# Phase 06: Orchestration And Validation

This phase rewires `Game` around the new modules and verifies the app behaves like the original plus first-person weapon positioning.

## Xonotic Basis

`CSQC_UpdateView` coordinates the frame, but it does not own all behavior. `Game` should do the same:

```txt
collect input
simulate movement
update camera from player state
update weapon viewmodel
render world
end input frame
```

## Current Code Constraints

`src/game.ts` currently owns many implementation details. This phase should leave it as an orchestrator with clear construction, update, resize, and dispose paths.

## Tasks

- `TASK-06-01-game-orchestrator-migration.md`
- `TASK-06-02-cleanup-disposal.md`
- `TASK-06-03-validation-checklist.md`

## Phase Done Criteria

- Old direct `FpsCamera` and world `Weapon` flow is gone.
- Weapon is mounted under camera.
- Basic walking and look still work.
- Build passes.
- Manual checks confirm no obvious runtime regressions.

