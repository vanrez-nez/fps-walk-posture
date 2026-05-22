# TASK-05-01: Weapon Definitions And Registry

## Objective

Create data definitions for weapons and a registry that can later support more than one weapon.

## Files To Create

- `src/weapons/WeaponDefinition.ts`
- `src/weapons/WeaponRegistry.ts`

## Proposed Type

```ts
export type WeaponDefinition = {
  id: string;
  displayName: string;
  modelUrl: string;
  basePose: WeaponPose;
  hiddenPose: WeaponPose;
  raiseDuration: number;
  dropDuration: number;
};
```

## Initial Definition

Create one weapon definition for the existing AR-23 model:

- `id`: `ar23`
- `displayName`: `AR-23 Liberator`
- `modelUrl`: current GLTF URL from constants
- `basePose`: tuned for lower-right first-person placement
- `hiddenPose`: lower than base pose for future cycle animation
- `raiseDuration`: placeholder, for example `0.18`
- `dropDuration`: placeholder, for example `0.14`

## Xonotic Basis

Xonotic weapons are registry objects with metadata and callbacks. This task ports the data side only. Behavior callbacks such as fire/reload are future work.

## Acceptance Criteria

- Registry can return a definition by ID.
- Registry can return weapon IDs in cycle order.
- The existing AR-23 asset is represented only once.
- No firing/reload behavior is added.

## Validation

```bash
npm run build
```

