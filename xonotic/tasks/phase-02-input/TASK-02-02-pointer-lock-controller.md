# TASK-02-02: Extract Pointer Lock Controller

## Objective

Move pointer lock and drag fallback behavior out of `FpsCamera`.

## File To Create

- `src/input/PointerLockController.ts`

## Current Code To Move

From `src/fps-camera.ts`:

- `isDragging`
- `isPointerLocked`
- `handleMouseDown`
- `handleMouseUp`
- `handlePointerLockChange`
- `requestPointerLock`
- the pointer-lock check inside `handleMouseMove`

## Proposed API

```ts
export class PointerLockController {
  constructor(domElement: HTMLElement);
  dispose(): void;
  shouldUseMouseDelta(): boolean;
}
```

Alternative API if it fits implementation better:

```ts
beginPointerRequest(event: MouseEvent): void;
isPointerLockedOrDragging(): boolean;
```

## Xonotic Basis

Xonotic's mouse input path applies mouse deltas before movement/camera systems consume the command. Pointer lock is browser-specific plumbing and should sit below the input command layer.

## Implementation Steps

1. Create the controller.
2. Preserve the current embedded-browser fallback comment: pointer lock may reject, but drag-look should still work.
3. Ensure `dispose` removes every listener it adds.
4. Temporarily keep `FpsCamera` behavior equivalent by either using this controller from `FpsCamera` or deferring integration to `InputSystem`.

## Acceptance Criteria

- Pointer lock logic is isolated.
- Drag-look fallback remains possible.
- No duplicate mouse listeners are left after disposal.

## Validation

```bash
npm run build
```

