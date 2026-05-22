# TASK-05-03: Weapon Cycle Controller Stub

## Objective

Create the weapon lifecycle controller that will later animate drop/raise movement. For this plan, it should compile and route state, but not perform visible animation.

## Files To Create

- `src/weapons/WeaponState.ts`
- `src/weapons/WeaponCycleController.ts`

## Lifecycle Enum

```ts
export enum WeaponLifecycleState {
  Clear = 'clear',
  Raise = 'raise',
  Drop = 'drop',
  InUse = 'in-use',
  Ready = 'ready',
}
```

## Proposed Controller API

```ts
export class WeaponCycleController {
  getState(): WeaponLifecycleState;
  getPoseOffset(): WeaponPoseOffset;
  isSwitching(): boolean;
  requestWeapon(id: string): void;
  update(delta: number): string | null;
  reset(activeWeaponId: string): void;
}
```

`update` may return a committed weapon ID when a switch completes. In the stub phase, it can complete immediately or remain idle when only one weapon exists.

## Xonotic Basis

Xonotic's `W_WeaponFrame` resolves requested switches, starts drop, clears, sets new weapon metadata, raises, and then marks ready. This controller preserves that lifecycle shape but leaves movement curves for a later phase.

## Stub Behavior

Recommended stub:

- Initial state is `Ready`.
- `requestWeapon` stores `pendingWeaponId` only if it differs from active.
- `update` returns the pending ID immediately and returns to `Ready`.
- `getPoseOffset` returns neutral offset.
- `isSwitching` returns false after the immediate transition.

Alternative acceptable stub:

- Run through `Drop -> Clear -> Raise -> Ready` over zero-duration internal transitions, but still return neutral pose.

## Explicit Non-Goals

- No visual lowering.
- No visual raising.
- No easing curves.
- No model preloading during switch.
- No attack gating beyond exposing state.

## Acceptance Criteria

- State names mirror Xonotic lifecycle concepts.
- Weapon change requests do not touch `Game` directly except through controller API.
- Pose offset is neutral for now.
- The controller can later become time-based without changing callers.

## Validation

```bash
npm run build
```

