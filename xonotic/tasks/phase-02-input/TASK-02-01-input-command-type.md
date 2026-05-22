# TASK-02-01: Define InputCommand

## Objective

Create a Xonotic-style input command type for one simulation frame.

## File To Create

- `src/input/InputCommand.ts`

## Proposed Type

```ts
export type InputCommand = {
  frameTime: number;
  forwardMove: number;
  sideMove: number;
  sprint: boolean;
  attackPrimary: boolean;
  attackSecondary: boolean;
  nextWeapon: boolean;
  previousWeapon: boolean;
  viewDeltaX: number;
  viewDeltaY: number;
};

export const EMPTY_INPUT_COMMAND: InputCommand = {
  frameTime: 0,
  forwardMove: 0,
  sideMove: 0,
  sprint: false,
  attackPrimary: false,
  attackSecondary: false,
  nextWeapon: false,
  previousWeapon: false,
  viewDeltaX: 0,
  viewDeltaY: 0,
};
```

## Xonotic Basis

`xonotic.md` describes how DarkPlaces fills `cl.cmd.forwardmove`, `sidemove`, buttons, view angles, and command timing. This type is the browser equivalent.

## Implementation Notes

- `forwardMove` should use `1` for forward and `-1` for backward.
- `sideMove` should use `1` for right and `-1` for left.
- `nextWeapon` and `previousWeapon` must be edge-triggered later, not held every frame.
- Keep attack fields even though firing is not part of this plan. They preserve the command shape for later.

## Acceptance Criteria

- The type compiles.
- No runtime behavior changes.
- Later player and weapon modules can consume this type without importing DOM APIs.

## Validation

```bash
npm run build
```

