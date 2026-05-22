# Phase 02 - Player Physics And Walking

## Goal

Move walking out of `fps-camera.ts` and into a custom kinematic `PlayerPhysics` module that implements the Dark Mod-inspired movement loop: input scaling, acceleration, directional friction, ground/air movement, simple jump, and infinite-plane grounding.

## Current Repo State

- `fps-camera.ts` currently moves its camera object directly from normalized WASD input and fixed walk/sprint speeds.
- There is no velocity, acceleration, jump, gravity, grounded state, or terrain query API.
- `terrain.ts` renders a plane at world `y=0`; it can become the simple ground provider.

## Relevant Dark Mod References

- `CmdScale`: normalizes axis input so diagonal movement is not faster.
- `Accelerate`: Quake 2-style acceleration using current speed along wish direction.
- `Friction`: removes velocity orthogonal to intended movement direction and increases stopping friction when no input exists.
- `WalkMove`: projects movement onto ground, accelerates, applies friction, then moves.
- `AirMove`: gives reduced air control and applies gravity.
- `CheckJump`: starts jump only from a valid grounded state.
- `MovePlayer`: chooses movement mode and produces one coherent player frame state.

## Target Interfaces

Add `src/player-physics.ts`:

```ts
export type PlayerPhysicsOptions = {
  startPosition?: THREE.Vector3;
  height?: number;
  walkSpeed?: number;
  sprintSpeed?: number;
  groundAcceleration?: number;
  airAcceleration?: number;
  groundFriction?: number;
  stopFrictionMultiplier?: number;
  gravity?: number;
  jumpSpeed?: number;
};

export type PlayerFrameState = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  acceleration: THREE.Vector3;
  grounded: boolean;
  jumped: boolean;
  horizontalSpeed: number;
  bobPhase: number;
  bobSin: number;
  stepOffset: number;
  landingImpulse: number;
};

export class PlayerPhysics {
  constructor(options?: PlayerPhysicsOptions);
  update(delta: number, input: InputSnapshot, terrain: Terrain, yaw: number): PlayerFrameState;
  getFrameState(target?: PlayerFrameState): PlayerFrameState;
}
```

Extend `src/terrain.ts`:

```ts
export type TerrainGroundHit = {
  grounded: boolean;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  height: number;
  materialFlags: {
    slick: boolean;
  };
};

export class Terrain {
  readonly object: THREE.Mesh;
  getGroundHit(position: THREE.Vector3, maxDistance: number, target?: TerrainGroundHit): TerrainGroundHit;
  tracePlayerMovement(start: THREE.Vector3, end: THREE.Vector3): { blocked: false; position: THREE.Vector3 };
}
```

Initial constants:

- `height`: 1.7
- `walkSpeed`: 5.5
- `sprintSpeed`: 9
- `groundAcceleration`: 10
- `airAcceleration`: 1
- `groundFriction`: 6
- `stopFrictionMultiplier`: 2.5
- `gravity`: 22
- `jumpSpeed`: 7
- infinite plane height: 0

## Implementation Steps

1. Add `PlayerPhysics` state: `position`, `velocity`, `previousVelocity`, `acceleration`, `grounded`, `jumpHeld`, `bobPhase`, `bobSin`, `landingImpulse`.
2. Implement `cmdScale(input, targetSpeed)`:
   - Use `moveX` and `moveZ`.
   - Return `0` when both axes are zero.
   - Use Dark Mod's max-axis divided by vector length formula so diagonal speed normalizes.
3. Compute yaw-relative basis each frame:
   - forward = `(-sin(yaw), 0, -cos(yaw))`
   - right = `(cos(yaw), 0, -sin(yaw))`
   - wish vector = `right * moveX + forward * moveZ`
4. Implement `accelerate(wishDir, wishSpeed, accel, delta)`:
   - `currentSpeed = velocity.dot(wishDir)`
   - `accelSpeed = accel * delta * (wishSpeed - currentSpeed)`
   - `velocity += wishDir * accelSpeed`
5. Implement directional friction:
   - Remove vertical velocity before friction on ground.
   - If no wish direction, multiply friction by stop multiplier.
   - Apply friction only to `vel - dot(vel, wishDir) * wishDir`.
6. Ground check with `terrain.getGroundHit()`:
   - Treat grounded if `position.y <= height` after integration or within a small snap range while falling.
   - Set player `position.y = height` when grounded.
   - Zero negative vertical velocity on landing.
7. Jump:
   - If `input.jumpPressed && grounded`, set `velocity.y = jumpSpeed`, `grounded = false`, `jumped = true`.
   - Do not retrigger while held because `InputController` exposes `jumpPressed` as a pulse.
8. Movement modes:
   - Grounded: accelerate with ground acceleration, apply ground friction, integrate horizontal movement.
   - Airborne: apply gravity, accelerate with air acceleration, integrate.
9. Bob values:
   - Use horizontal speed after physics.
   - Increment `bobPhase` only while grounded and moving above a small threshold.
   - Reset or ease down bob while idle/airborne.
   - `bobSin = abs(sin(bobPhase))`, matching the Dark Mod positive sine hump.
10. Landing impulse:
   - On transition from airborne to grounded, store a normalized impulse from vertical impact speed.
   - Decay impulse toward zero each frame for camera/weapon landing dip.
11. Update `game.ts` so player physics updates before camera. Pass `playerFrame.position` to camera instead of camera moving itself.

## Edge Cases

- Clamp `delta` in `game.ts` as it currently does to avoid huge physics jumps after tab sleep.
- Keep movement stable if input vector is zero.
- Do not allow double jump.
- When landing from a jump, bob should not instantly snap to a high value.
- Horizontal velocity should settle to near zero under idle friction.
- Infinite plane must not let the player sink below eye height.

## Acceptance Checks

- `npm run build` passes.
- WASD movement works relative to camera yaw.
- Holding W+D is not faster than holding W.
- Shift increases target speed.
- Releasing movement keys makes velocity decay instead of stopping instantly.
- Space jumps only when grounded and the player lands back at eye height over the plane.
- Camera no longer owns movement state after this phase.
