# TASK-04-01: Define Weapon Pose Types

## Objective

Create shared types for weapon base poses and additive pose offsets.

## File To Create

- `src/weapons/WeaponPose.ts`

## Proposed Types

```ts
export type WeaponPose = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: number;
};

export type WeaponPoseOffset = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
};

export function createNeutralWeaponPoseOffset(): WeaponPoseOffset;
```

## Xonotic Basis

Xonotic layers weapon position from base viewmodel alignment plus follow, lean, bob, and animation state. These types make those layers explicit.

## Implementation Notes

- Use factory functions for `Vector3` and `Euler` values to avoid shared mutable objects.
- Keep base pose and additive offsets separate.
- Do not implement animation curves in this task.

## Acceptance Criteria

- Pose types compile.
- Other weapon modules can import pose types without importing player modules.
- Neutral pose offset returns zero position and zero rotation.

## Validation

```bash
npm run build
```

