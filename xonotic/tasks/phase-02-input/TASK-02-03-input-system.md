# TASK-02-03: Implement InputSystem

## Objective

Create `InputSystem` to own keyboard/mouse listeners and emit `InputCommand` snapshots.

## File To Create

- `src/input/InputSystem.ts`

## Current Code To Review And Move

- `src/fps-camera.ts` key set and movement key handling.
- `src/fps-camera.ts` mouse move handling.
- `src/fps-camera.ts` pointer lock setup.

## Proposed API

```ts
export class InputSystem {
  constructor(domElement: HTMLElement);
  sample(frameTime: number): InputCommand;
  endFrame(): void;
  dispose(): void;
}
```

`sample` should return accumulated mouse deltas and current key state. `endFrame` should clear one-frame values like `viewDeltaX`, `viewDeltaY`, `nextWeapon`, and `previousWeapon`.

## Key Mapping

- `KeyW`: `forwardMove += 1`
- `KeyS`: `forwardMove -= 1`
- `KeyD`: `sideMove += 1`
- `KeyA`: `sideMove -= 1`
- `ShiftLeft` or `ShiftRight`: `sprint`
- `MouseLeft`: `attackPrimary`
- `MouseRight`: `attackSecondary`
- `KeyQ` or `BracketLeft`: `previousWeapon`
- `KeyE` or `BracketRight`: `nextWeapon`
- Mouse wheel up/down can also map to previous/next if desired, but it must be edge-triggered.

## Xonotic Basis

This mirrors the "Input to user command" section of `xonotic.md`: clear movement fields, fill them from key state, apply mouse deltas, encode buttons, and pass frame timing through.

## Implementation Steps

1. Add the class and listener cleanup.
2. Prevent default for movement and weapon-cycle keys.
3. Accumulate mouse movement only when pointer lock or drag fallback is active.
4. Implement edge-triggered actions for next/previous weapon.
5. Update `FpsCamera` only enough to accept externally provided input if Phase 03 has not replaced it yet.
6. Re-read `src/fps-camera.ts` and confirm DOM listeners are not duplicated.

## Acceptance Criteria

- `InputSystem.sample(delta)` returns correct movement axes.
- Mouse deltas reset after `endFrame`.
- Weapon switch command fields trigger once per press or wheel action.
- Existing pointer-lock controls still work once wired.

## Validation

```bash
npm run build
```

Manual check after wiring:

- Click and drag or pointer-lock look still changes view.
- WASD still moves.
- Holding `E` does not spam multiple `nextWeapon` commands unless intentionally repeated by key repeat handling.

