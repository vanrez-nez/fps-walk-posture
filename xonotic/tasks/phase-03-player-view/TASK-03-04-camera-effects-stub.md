# TASK-03-04: Add CameraEffects Stub

## Objective

Create a place for camera bob and view-height smoothing without implementing full polish now.

## File To Create

- `src/player/CameraEffects.ts`

## Proposed API

```ts
export type CameraEffectOffset = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
};

export class CameraEffects {
  update(state: PlayerState, delta: number): CameraEffectOffset;
  reset(): void;
}
```

For now, return neutral offsets.

## Xonotic Basis

Xonotic separates camera bob from weapon follow/lean/bob. Camera bob changes the view origin. Weapon effects change only the viewmodel. This stub preserves that separation for later.

## Current Code To Review

There is no camera bob today. This task should not introduce visible camera motion unless explicitly requested later.

## Acceptance Criteria

- Stub compiles.
- `FpsViewRig` can optionally consume the neutral offset.
- No visible behavior changes.

## Validation

```bash
npm run build
```

