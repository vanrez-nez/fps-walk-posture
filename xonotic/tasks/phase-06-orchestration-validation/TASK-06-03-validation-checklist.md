# TASK-06-03: Validation Checklist

## Objective

Verify the completed port meets the requested scope: basic FPS walking, first-person weapon positioning, and stubbed weapon cycle structure.

## Build Validation

Run:

```bash
npm run build
```

Pass condition:

- TypeScript build succeeds.
- Vite build succeeds.

## Runtime Validation

Run the dev server:

```bash
npm run dev
```

Check:

- Page loads without uncaught console errors.
- Canvas fills the viewport.
- Pointer lock or drag-look works.
- `W`, `A`, `S`, `D` move the player.
- Diagonal movement is not faster than straight movement.
- Shift sprint changes speed.
- Looking up/down does not make walking move vertically.
- Resize keeps aspect ratio correct.
- Existing terrain still renders.
- Weapon appears in first-person view.
- Weapon follows camera motion.
- Weapon does not remain at a fixed world position.
- Next/previous weapon inputs reach the cycle controller.
- With one weapon, next/previous does not cause visible errors or repeated reloads.

## Source Review

After implementation, re-read:

- `src/game.ts`
- `src/input/InputSystem.ts`
- `src/player/PlayerMovement.ts`
- `src/player/FpsViewRig.ts`
- `src/weapons/WeaponViewModel.ts`
- `src/weapons/WeaponCycleController.ts`

Confirm:

- DOM event handling is isolated to input modules.
- Movement does not import weapon modules.
- Weapon cycle does not import DOM or movement implementation.
- Viewmodel pose layers are separate from camera effects.
- `Game` update order matches the planned frame pipeline.

## Scope Guard

The following should still be absent unless a later task explicitly added them:

- firing,
- reload,
- recoil,
- true aim traces,
- muzzle flash,
- projectile spawning,
- full swept collision,
- jump/crouch,
- animated weapon lower/raise.

## Acceptance Criteria

- All runtime checks pass.
- Any failed check is documented with file references and a follow-up task.
- The code is ready for a later phase that implements actual weapon cycle movement.

