# TASK-04-03: Stub Weapon Pose Layers

## Objective

Create explicit pose layer hooks for Xonotic-style weapon motion, but return neutral offsets for now.

## File To Create

- `src/weapons/WeaponPoseLayers.ts`

## Proposed API

```ts
export class WeaponPoseLayers {
  update(args: {
    playerState: PlayerState;
    delta: number;
  }): WeaponPoseOffset[];

  reset(): void;
}
```

Optional lower-level methods:

```ts
computeFollowOffset(...): WeaponPoseOffset;
computeLeanOffset(...): WeaponPoseOffset;
computeBobOffset(...): WeaponPoseOffset;
```

## Xonotic Basis

Stub the three layers described in `xonotic.md`:

- `calc_followmodel_ofs`: velocity-derived follow offset.
- `leanmodel_ofs`: view-angle delta lean.
- `bobmodel_ofs`: weapon-only walking bob.

## Implementation Notes

- For this task, all offsets should be neutral.
- Keep method names close enough to Xonotic concepts that later implementation is obvious.
- Do not apply camera bob here. Camera bob belongs in `CameraEffects`.

## Acceptance Criteria

- Weapon pose update accepts player state and delta.
- Follow, lean, and bob layers exist as named extension points.
- Visible weapon remains stable because offsets are neutral.

## Validation

```bash
npm run build
```

