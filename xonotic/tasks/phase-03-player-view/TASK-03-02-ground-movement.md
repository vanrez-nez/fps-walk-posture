# TASK-03-02: Implement Basic Ground Movement

## Objective

Move walking out of `FpsCamera` and implement a small Xonotic-inspired ground movement step.

## File To Create

- `src/player/PlayerMovement.ts`

## Proposed API

```ts
export class PlayerMovement {
  update(state: PlayerState, command: InputCommand): void;
}
```

## Algorithm For This Pass

1. Compute yaw-only forward and right vectors.
2. Build wish velocity:

```txt
wishvel = forward * command.forwardMove + right * command.sideMove
```

3. Normalize to `wishdir` when non-zero.
4. Select max speed from walk/sprint.
5. Apply ground friction to horizontal velocity.
6. Accelerate along `wishdir`.
7. Integrate position using `velocity * frameTime`.
8. Force flat-ground Y/height behavior for now.

## Simplified Friction And Acceleration

Use the simpler prediction mirror described in `xonotic.md`:

```txt
scale = 1 - dt * friction * (speed < stopspeed ? stopspeed / speed : 1)
addspeed = wishspeed - dot(velocity, wishdir)
accelspeed = min(accel * dt * wishspeed, addspeed)
velocity += accelspeed * wishdir
```

Guard against divide-by-zero when speed is near zero.

## Current Code To Preserve

`FpsCamera.update` currently:

- normalizes diagonal movement,
- uses yaw only,
- supports sprint speed,
- keeps Y equal to height.

The new movement should feel close enough that the port does not regress basic controls.

## Deferred Work

Do not implement:

- air acceleration,
- jumping,
- crouching,
- swept collision,
- step-up,
- step-down,
- slick/water/ladder state.

Add comments or TODO markers only where they identify clear extension points.

## Acceptance Criteria

- WASD movement works through `PlayerState`.
- Diagonal movement is normalized.
- Pitch does not influence walking direction.
- Movement is delta-time based.
- No DOM or camera imports are needed in `PlayerMovement`.

## Validation

```bash
npm run build
```

Manual check after wiring:

- Move forward, backward, strafe, diagonal, and sprint.
- Look sharply up/down and confirm WASD still moves on the ground plane.

