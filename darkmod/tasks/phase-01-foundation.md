# Phase 01 - Foundation And Module Boundaries

## Goal

Separate input sampling and frame data contracts from camera movement so later phases can port Dark Mod-inspired physics, camera composition, and weapon presentation without rewriting the game loop repeatedly.

## Current Repo State

- `game.ts` owns the render loop and currently calls `fpsCamera.update(delta)`.
- `fps-camera.ts` listens to keyboard and mouse events, handles pointer lock, stores movement keys, rotates the camera, and directly moves its object.
- `terrain.ts` and `weapon.ts` have no dependency on input or frame state.
- `darkmod.md` identifies the Dark Mod split as `idPlayer` coordination, `idPhysics_Player` movement, `idPlayerView` view effects, and `idWeapon` presentation.

## Relevant Dark Mod References

- Frame pipeline: `idPlayer::Think` samples command state and coordinates systems.
- `EvaluateControls` handles impulses, speed, and view angles before movement.
- `Move` passes `usercmd` and view angles into `idPhysics_Player`.
- `CalculateFirstPersonView`, `CalculateRenderView`, and `PresentWeapon` consume already-computed movement/view state.

## Target Interfaces

Add `src/input.ts` with:

```ts
export type WeaponSelectIntent = {
  next: boolean;
  previous: boolean;
  slot: number | null;
};

export type InputSnapshot = {
  moveX: number;
  moveZ: number;
  lookX: number;
  lookY: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  sprintHeld: boolean;
  crouchHeld: boolean;
  attackHeld: boolean;
  blockHeld: boolean;
  weaponSelect: WeaponSelectIntent;
};

export class InputController {
  constructor(domElement: HTMLElement);
  dispose(): void;
  sampleFrame(): InputSnapshot;
}
```

Behavior details:

- `moveX`: `A=-1`, `D=+1`.
- `moveZ`: `S=-1`, `W=+1`.
- `lookX/lookY`: accumulated pointer movement since the previous `sampleFrame`, then reset to zero.
- `jumpPressed`: true only on the frame Space transitions from up to down.
- `jumpHeld`: true while Space is held.
- `sprintHeld`: Shift left or right.
- `crouchHeld`: Control left or right or `KeyC`.
- `attackHeld`: left mouse button.
- `blockHeld`: right mouse button.
- `weaponSelect.next`: `WheelDown` or `KeyE`.
- `weaponSelect.previous`: `WheelUp` or `KeyQ`.
- `weaponSelect.slot`: numeric keys 1-9, otherwise null.

## Implementation Steps

1. Move all DOM event binding and pointer-lock logic out of `fps-camera.ts` into `InputController`.
2. Keep the existing pointer-lock fallback behavior: if pointer lock fails in the embedded browser, drag-look should still produce look deltas while the left mouse button is down.
3. Make `InputController` prevent default browser behavior for movement, jump, sprint, crouch, number weapon keys, and right-click context menu on the canvas.
4. Add `sampleFrame()` to return a fresh immutable snapshot each frame and clear one-frame fields (`lookX`, `lookY`, `jumpPressed`, weapon wheel/select pulses).
5. Update `game.ts` to construct `InputController` with `renderer.domElement`, call `const input = inputController.sampleFrame()` inside `animate`, and pass it to downstream modules.
6. In phase 1 only, keep visible behavior equivalent by temporarily passing the input snapshot to `FpsCamera.update(delta, input)` and letting `FpsCamera` still move its object. Phase 2 will remove direct movement from the camera.
7. Keep Stats FPS meter setup in `game.ts` unchanged.

## Edge Cases

- If the window loses focus, clear held keys and mouse button state so movement does not stick.
- Pointer lock can be absent or rejected; drag-look must still work.
- Mouse wheel events must set next/previous for one frame only.
- Repeated keydown events must not retrigger `jumpPressed` while Space is held.
- Existing `cursor: none` CSS should continue to hide browser cursor.

## Acceptance Checks

- `npm run build` passes.
- Clicking and dragging still rotates the camera if pointer lock is rejected.
- Pointer lock mode still rotates from raw mouse movement.
- WASD, Shift, and resize behavior are unchanged after phase 1.
- The FPS meter remains visible and the crosshair remains centered.
- `InputController.dispose()` removes all event listeners added by the controller.
