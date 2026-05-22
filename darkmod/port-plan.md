# Dark Mod Port Plan For The Three.js FPS Prototype

## Purpose

This document converts `darkmod.md` into a concrete implementation roadmap for the current Three.js/Vite prototype. The target is not a full Dark Mod clone. The target is a basic but well-structured FPS controller with Dark Mod-inspired walking, camera composition, and first-person weapon presentation, plus stable stubs for later weapon change-cycle motion.

Current repo state:

- `src/game.ts` coordinates scene setup, render loop, resize, GLTF loading, Stats FPS panel, and calls `FpsCamera.update(delta)`.
- `src/fps-camera.ts` currently owns pointer lock, keyboard input, yaw/pitch, and direct WASD position changes.
- `src/terrain.ts` is only a rendered infinite-looking plane. It has no ground/collision query API.
- `src/weapon.ts` only loads, scales, centers, and exposes the GLTF model group.
- `public/assets/models/ar23_liberator_helldivers_2/scene.gltf` is the current weapon-like model.

Relevant Dark Mod anchors from `darkmod.md`:

- Frame pipeline: `idPlayer::Think`, `EvaluateControls`, `Move`, `CalculateFirstPersonView`, `CalculateRenderView`, and `idGameLocal::Draw`.
- Movement: `CmdScale`, `Accelerate`, `Friction`, `WalkMove`, `AirMove`, `CheckJump`, `MovePlayer`.
- Camera: `UpdateViewAngles`, `GetEyePosition`, `GetViewPos`, `BobCycle`, `AngleOffset`.
- Weapon: `UpdateWeapon`, `Weapon_Combat`, `PresentWeapon`, `CalculateViewWeaponPos`, `GunTurningOffset`, `GunAcceleratingOffset`.

## Target Architecture

Keep the code split explicit and close to the Dark Mod ownership model:

- `game.ts` remains the top-level coordinator. It samples input, advances player physics, composes the camera, updates weapon presentation, then renders.
- `input.ts` owns keyboard/mouse state and emits an immutable per-frame `InputSnapshot`.
- `player-physics.ts` owns kinematic movement state: position, velocity, grounded/jump state, acceleration, bob phase inputs, and landing impulse.
- `fps-camera.ts` owns yaw/pitch and view composition only. It should stop moving the player directly.
- `terrain.ts` keeps rendering the plane and adds ground/collision query methods.
- `weapon.ts` becomes a viewmodel presenter that receives camera/player frame data and computes first-person weapon transforms.
- `weapon-cycle.ts` is a compile-ready stub for later lower/raise/switch/reload phases. It must not change visible behavior in the first implementation.

Planned frame data flow:

```text
InputController.sampleFrame()
  -> Game.update(delta)
    -> PlayerPhysics.update(delta, input, terrain, cameraYaw)
    -> FpsCamera.update(delta, input.look, playerFrame, weapon/recoil offsets)
    -> Weapon.update(delta, weaponPresentationFrame, weaponCycleOffset)
    -> renderer.render(scene, fpsCamera.camera)
```

The important separation is that input is sampled once, physics updates body state, camera composes the eye/view state, and weapon presentation consumes the final view.

## Shared Type Shapes

The implementation should add shared types near the owning modules. If circular imports become awkward, place only pure data types in `src/fps-types.ts`.

```ts
export type WeaponSelectIntent = {
  next: boolean;
  previous: boolean;
  slot: number | null;
};

export type InputSnapshot = {
  moveX: number;       // -1 left, +1 right
  moveZ: number;       // -1 backward, +1 forward
  lookX: number;       // pointer delta since last frame
  lookY: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  sprintHeld: boolean;
  crouchHeld: boolean;
  attackHeld: boolean;
  blockHeld: boolean;
  weaponSelect: WeaponSelectIntent;
};

export type TerrainGroundHit = {
  grounded: boolean;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  height: number;
  materialFlags: {
    slick: boolean;
  };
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

export type ViewFrameState = {
  origin: THREE.Vector3;
  quaternion: THREE.Quaternion;
  yaw: number;
  pitch: number;
  viewBobOffset: THREE.Vector3;
  viewBobAngles: THREE.Euler;
  recoilAngles: THREE.Euler;
};

export type WeaponPresentationFrame = {
  view: ViewFrameState;
  playerVelocity: THREE.Vector3;
  playerAcceleration: THREE.Vector3;
  bobPhase: number;
  bobSin: number;
  lookDelta: THREE.Vector2;
  landingImpulse: number;
  recoil: {
    active: boolean;
    progress: number;
  };
};

export type WeaponCycleOffset = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  visible: boolean;
};

export interface WeaponCycleController {
  requestSelect(slot: number): void;
  requestNext(): void;
  requestPrevious(): void;
  update(delta: number): void;
  getPresentationOffset(target?: WeaponCycleOffset): WeaponCycleOffset;
}
```

## Phase Plan

1. Foundation: split input/state responsibilities without changing visible behavior more than necessary.
2. Player physics: port `CmdScale`, acceleration, directional friction, simple jump, and infinite-plane grounding.
3. Camera: move yaw/pitch and bob composition into `fps-camera.ts`, driven by player frame state.
4. Weapon positioning: present the GLTF as a first-person viewmodel with Dark Mod-inspired bob, turn lag, movement lag, landing dip, and neutral recoil plumbing.
5. Weapon cycle stubs: create a no-op switch/lower/raise/reload state machine interface ready for future motion.
6. Integration and verification: build and browser acceptance, preserving current FPS meter, crosshair, cursor hiding, resize, and GLTF loading.

See `darkmod/tasks/README.md` for the task order and the phase documents for implementation details.

## Acceptance Criteria

The finished implementation of this plan should meet these checks:

- `npm run build` passes after every phase.
- WASD movement is relative to camera yaw.
- Diagonal movement is normalized and not faster than single-axis movement.
- Shift sprint increases speed; idle friction decays velocity to rest.
- Space jumps only from grounded state and returns to the infinite plane.
- Pitch clamps cleanly; yaw remains continuous.
- View bob starts while walking/running, stops cleanly while idle, and differs between walk and sprint.
- Weapon model remains in first-person view, inherits camera orientation, and responds to bob, look lag, movement lag, and landing offsets.
- Weapon cycle stubs accept next/previous/select requests and compile without changing visible behavior.
- Existing FPS meter, crosshair, hidden cursor, resize behavior, and GLTF model loading remain intact.

## Out Of Scope For This Port

- Full collision hulls, wall slide collision, stairs, ladders, ropes, mantling, water, crouch collision, projectiles, damage, ammo, AI, inventories, sound propagation, portals, and postprocess effects.
- Real weapon switching animations. Only the extension structure and neutral offsets are included.
- Adding a physics dependency. Use custom kinematic movement because the current terrain is an infinite plane and the Dark Mod algorithms map directly to a lightweight controller.
