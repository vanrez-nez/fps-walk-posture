# Phase 06 - Integration And Verification

## Goal

Integrate all previous phases into one stable FPS prototype and verify that the Dark Mod-inspired control loop is practical in the current Three.js/Vite app.

## Current Repo State

Before this phase, the app should have:

- `InputController` producing frame snapshots.
- `PlayerPhysics` producing movement and bob frame state.
- `FpsCamera` composing camera transform from input plus player state.
- `Terrain` providing visual plane and ground query API.
- `Weapon` presenting a first-person viewmodel from view/player frame data.
- `BasicWeaponCycleController` accepting requests and returning neutral offsets.

## Relevant Dark Mod References

- Whole-frame order from `idPlayer::Think` and `idGameLocal::Draw`.
- `MovePlayer` state output before camera composition.
- `CalculateFirstPersonView` before weapon presentation.
- `PresentWeapon` after first-person view exists.

## Target Interfaces

This phase should not introduce new public interfaces. It should verify the interfaces added by phases 1-5 work together:

- `InputController.sampleFrame(): InputSnapshot`
- `PlayerPhysics.update(delta, input, terrain, yaw): PlayerFrameState`
- `FpsCamera.update(delta, input, player): ViewFrameState`
- `Weapon.update(delta, presentationFrame, cycleOffset): void`
- `BasicWeaponCycleController.update(delta): void`
- `BasicWeaponCycleController.getPresentationOffset(): WeaponCycleOffset`

## Required Game Loop Order

`game.ts` should update in this exact order:

```ts
this.frameId = requestAnimationFrame(this.animate);
this.stats.begin();

const input = this.input.sampleFrame();
const player = this.playerPhysics.update(delta, input, this.terrain, this.fpsCamera.yaw);
const view = this.fpsCamera.update(delta, input, player);

this.weaponCycle.applyInput(input.weaponSelect);
this.weaponCycle.update(delta);
this.weapon.update(delta, {
  view,
  playerVelocity: player.velocity,
  playerAcceleration: player.acceleration,
  bobPhase: player.bobPhase,
  bobSin: player.bobSin,
  lookDelta: new THREE.Vector2(input.lookX, input.lookY),
  landingImpulse: player.landingImpulse,
  recoil: { active: false, progress: 0 },
}, this.weaponCycle.getPresentationOffset());

this.renderer.render(this.scene, this.fpsCamera.camera);
this.stats.end();
```

If `applyInput` is not a separate method in phase 5, keep the same logical order with `requestSelect`, `requestNext`, and `requestPrevious`.

## Implementation Steps

1. Verify ownership:
   - `InputController` is the only DOM input owner.
   - `PlayerPhysics` is the only movement owner.
   - `FpsCamera` is the only camera transform owner.
   - `Weapon` is the only viewmodel transform owner.
   - `Game` is the only coordinator.
2. Verify scene graph:
   - Keep terrain in world scene.
   - Keep player/camera object in world scene.
   - Keep weapon group in world scene unless a later implementation intentionally parents it to a dedicated viewmodel scene.
3. Verify asset behavior:
   - GLTF still loads from `/assets/models/ar23_liberator_helldivers_2/scene.gltf`.
   - `app.dataset.modelLoaded` still flips to `true` after load.
4. Verify CSS/UI:
   - Crosshair remains centered.
   - Browser cursor and 3D cursor remain hidden.
   - Stats FPS panel remains visible and does not re-enable cursor.
5. Verify build and browser:
   - Run `npm run build`.
   - Run local Vite dev server.
   - Open the local page and perform the manual checks below.

## Edge Cases

- Double input listeners: camera and input controller both responding to keys.
- Coordinate sign mismatch: W moves backward or weapon appears behind camera.
- Bob tied to input instead of velocity: bob continues while sliding to a stop or stops while velocity remains.
- Weapon model near-plane clipping: base offset too close to camera.
- Recoil/bob rotations accumulating instead of recomposing from neutral each frame.
- Pointer lock rejection breaking drag-look in the embedded browser.
- Stats panel or crosshair unintentionally capturing movement or pointer-lock clicks.

## Acceptance Checks

- On load, page renders the terrain, crosshair, Stats panel, and weapon model.
- Mouse movement changes view direction.
- Pitch clamps before flipping over.
- WASD movement follows camera yaw.
- W+D is not faster than W.
- Shift increases speed.
- Releasing movement keys causes smooth friction stop.
- Space jumps only while grounded.
- Landing returns to the plane and creates a small camera/weapon dip.
- Walking creates camera bob and weapon bob.
- Sprinting changes bob intensity or cadence.
- Q/E/number weapon-cycle inputs do not crash and do not visibly alter the weapon.
- Window resize keeps the camera aspect correct.

## Done Criteria

- All manual checks pass in the browser.
- `npm run build` passes.
- No new package dependency was added.
- Code is still organized around the module ownership listed above.
- `darkmod/port-plan.md` remains accurate after implementation.
