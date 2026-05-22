# TASK-00-02: Target Module Map

## Objective

Define the target file layout and dependency direction before source migration begins.

## Target Layout

```txt
src/
  core/
    Constants.ts
    Events.ts
    GameState.ts

  input/
    InputCommand.ts
    InputSystem.ts
    PointerLockController.ts

  player/
    PlayerState.ts
    PlayerMovement.ts
    PlayerController.ts
    FpsViewRig.ts
    CameraEffects.ts

  weapons/
    WeaponDefinition.ts
    WeaponRegistry.ts
    WeaponInventory.ts
    WeaponState.ts
    WeaponCycleController.ts
    WeaponPose.ts
    WeaponPoseLayers.ts
    WeaponViewModel.ts

  world/
    Terrain.ts
    Lighting.ts
    GroundCollider.ts
```

## Dependency Rules

- `core` imports only external libraries or no imports.
- `input` imports `core` only if constants are needed.
- `player` may import `core` and `input` types.
- `weapons` may import `core`, `player` types, and Three.js.
- `world` may import Three.js and `core`.
- `Game` may import all systems because it is the orchestrator.
- `InputSystem` must not import player or weapon modules.
- `PlayerMovement` must not import weapon modules.
- `WeaponCycleController` must not mutate player movement or camera state.

## Xonotic Basis

Xonotic's `CSQC_UpdateView` aggregates systems, but input handling, player movement, camera setup, crosshair, and weapon state live in separate source areas. This map keeps that same separation while fitting the small Vite/Three.js app.

## Acceptance Criteria

- Every planned module has a clear owner.
- Dependencies point toward lower-level data/types, not sideways across gameplay systems.
- The map avoids circular imports.
- The map leaves room for later weapon change animation without forcing it into `Game`.

## Validation

Before implementation, compare this map against the current imports:

```bash
find src -maxdepth 3 -type f -print
```

After each phase, run:

```bash
npm run build
```

