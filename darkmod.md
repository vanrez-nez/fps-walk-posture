# The Dark Mod FPS Camera, Walking, and Weapon Systems

Source snapshot:

- `external/darkmod_src` at `44de96fd6`
- The repository is the C++ engine/game source. Runtime `.def`, `.script`, model, and mission package assets are not present here, so this document focuses on the C++ gameplay, physics, view, and weapon host systems.

The Dark Mod is built on a Doom 3-style split between an actor/controller (`idPlayer`), a specialized collision/movement simulator (`idPhysics_Player`), a view renderer/effect layer (`idPlayerView`), and a script-driven weapon entity (`idWeapon`). The FPS camera is not a standalone class. It is assembled every frame from player input, physics state, view kick, lean state, bob state, and render-view selection.

## Source Map

Player frame coordinator:

- `external/darkmod_src/game/Player.h`
  - `idPlayer` owns `idPhysics_Player physicsObj`, `idPlayerView playerView`, the current `idWeapon` pointer, view angles, bob state, eye height, FOV interpolation, and weapon selection state.
  - Camera methods are declared around `GetRenderView`, `CalculateRenderView`, `CalculateFirstPersonView`, `CalculateViewWeaponPos`, `GetEyePosition`, and `GetViewPos`.
  - Immobilization flags include movement, view angle, crouch, jump, mantle, climb, attack, weapon select, and lean.
- `external/darkmod_src/game/Player.cpp`
  - `Think`: main per-player tick, line 7773.
  - `EvaluateControls`: impulses, speed, view angles, line 6403.
  - `AdjustSpeed`: run, walk, creep, crouch, encumbrance, swim speed, line 6647.
  - `Move`: sets physics mode and calls player physics, line 6966.
  - `BobCycle`: footstep timing, view bob angles, view bob offsets, line 4965.
  - `UpdateViewAngles`: view angle clamping and lean-aware yaw validation, line 5164.
  - `CalculateFirstPersonView`: first-person view origin/axis, line 8971.
  - `CalculateRenderView`: final render camera selection and FOV, line 9070.
  - `CalculateViewWeaponPos`: weapon bob, lag, and landing offsets, line 8773.
  - `Weapon_Combat`: player-level weapon state and attack/block routing, line 4203.
  - `UpdateWeapon`: active GUI/grabber/combat routing plus weapon presentation, line 4486.

Player physics and walking:

- `external/darkmod_src/game/physics/Physics_Player.h`
  - `pmtype_t` movement modes: normal, dead, spectator, freeze, noclip.
  - `playerPState_t` stores origin, velocity, push velocity, step-up amount, movement type, movement flags, and movement timer.
  - `EMantlePhase` stores the mantle state machine: not mantling, hang, pull, pull fast, shift hands, push, push non-crouched, fix clipping, canceling.
  - Public input and feedback methods include `SetSpeed`, `SetMaxStepHeight`, `SetMaxJumpHeight`, `SetMovementType`, `SetPlayerInput`, `HasJumped`, `HasSteppedUp`, `IsCrouching`, `OnRope`, `OnLadder`, and lean getters.
- `external/darkmod_src/game/physics/Physics_Player.cpp`
  - Movement constants, lines 30-80.
  - `CmdScale`: normalized user input scaling, line 168.
  - `Accelerate`: Quake 2-style acceleration, line 212.
  - `SlideMove`: bump/clip/step/push movement solver, line 258.
  - `Friction`: state-dependent friction projected off the intended move direction, line 658.
  - `WaterMove`, `AirMove`, `WalkMove`, `RopeMove`, `LadderMove`: movement mode handlers, lines 769, 986, 1031, 1264, and 1661.
  - `CheckGround`, `CheckDuck`, `CheckJump`, `CheckRopeJump`: contact, crouch, and jump transitions, lines 1970, 2121, 2490, and 2599.
  - `MovePlayer`: top-level physics movement state machine, line 2718.
  - `SetPlayerInput`: stores `usercmd` and computes command yaw/pitch deltas, line 3482.
  - `Evaluate`: physics entry from the game frame, line 3606.
  - Mantle: `UpdateMantleTimers`, `StartMantle`, `PerformMantle`, lines 4173, 4354, and 5076.
  - Lean: `UpdateLeanAngle`, `LeanMove`, `UpdateLeanPhysics`, `UpdateLeanedInputYaw`, `UpdateLean`, lines 5411, 5591, 5767, 5811, and 5958.

View rendering and camera effects:

- `external/darkmod_src/game/PlayerView.h`
  - `idPlayerView` owns damage blobs, kick angles, double vision, tunnel vision, shake, and post-process selection.
- `external/darkmod_src/game/PlayerView.cpp`
  - `DamageImpulse`: damage-driven view kick, double vision, and screen blobs, line 218.
  - `WeaponFireFeedback`: recoil kick, line 350.
  - `CalculateShake`, `ShakeAxis`, `AngleOffset`: shake and kick offsets, lines 370, 388, and 399.
  - `SingleView`: normal scene render plus listener placement and overlays, line 425.
  - `PeekView`: temporary alternate render from a peek entity, line 639.
  - `RenderPlayerView`: draw-time selection among skip effects, underwater blur, peek, and single view, line 956.
- `external/darkmod_src/game/Game_local.cpp`
  - `idGameLocal::Draw` calls `player->playerView.RenderPlayerView(player->hud)`, lines 3582 and 3591.

Weapon system:

- `external/darkmod_src/game/Weapon.h`
  - `idWeapon` owns script booleans (`WEAPON_ATTACK`, `WEAPON_BLOCK`, `WEAPON_RELOAD`, `WEAPON_RAISEWEAPON`, `WEAPON_LOWERWEAPON`), weapon status, script thread, view model transform, muzzle transform, ammo fields, kick fields, joints, lights, smoke, and viewmodel offset tuning.
- `external/darkmod_src/game/Weapon.cpp`
  - `Spawn` creates the world model and script thread, line 174.
  - `SetOwner` binds weapon ownership to `idPlayer`, line 192.
  - `GetWeaponDef` loads weapon decl values, model, joints, ammo, smoke, GUI light, kick, and animation parameters, line 819.
  - `SetModel`, `GetGlobalJointTransform`: model and joint transforms, lines 1346 and 1375.
  - `Raise`, `PutAway`, `LowerWeapon`, `RaiseWeapon`: high-level transition flags and hide interpolation, lines 1426, 1437, 1472, and 1490.
  - `BeginAttack`, `EndAttack`, `BeginBlock`, `EndBlock`: player input to script booleans, lines 1662, 1720, 1737, and 1759.
  - `SetState`, `ConstructScriptObject`, `UpdateScript`: script object state machine, lines 1880, 2074, and 2134.
  - `MuzzleRise`, `PresentWeapon`: recoil presentation and viewmodel render placement, lines 2039 and 2213.
  - `Event_LaunchProjectiles`, `Event_Melee`: C++ events called by weapon scripts, lines 3168 and 3397.
- `external/darkmod_src/game/Inventory/WeaponItem.cpp`
  - `HasAmmo`, `UseAmmo`, and active projectile definition storage, lines 169, 178, and 274.
- `external/darkmod_src/game/MeleeWeapon.cpp`
  - Additional melee-specific support lives here, but standard melee dispatch still goes through `idWeapon::Event_Melee`.

## Frame Pipeline

The player tick path is:

1. `idPlayer::Think` copies `gameLocal.usercmds` into `usercmd`, latches `oldButtons`, applies always-run inversion, disables Doom 3 downward crouch input, and zeroes movement during cinematics or immobilization.
2. `Think` logs movement deltas into `loggedAccel` for weapon lag, routes GUI mouse if a GUI has focus, and passes push velocity to the weapon.
3. `EvaluateControls` handles impulse changes, scoreboard state, `AdjustSpeed`, and `UpdateViewAngles`.
4. `Move` configures `idPhysics_Player`: step height, jump height, movement type, contents, clip mask, debug flag, and `SetPlayerInput(usercmd, viewAngles)`. It then calls `RunPhysics`.
5. `idPhysics_Player::Evaluate` unlinks the clip model, handles master bindings, calls `MovePlayer`, applies push forces, and relinks the clip model.
6. `Move` smooths eye height after physics, updates animation booleans such as crouch, on-ground, on-ladder, jump, and water level, and records jump impulses for weapon bounce.
7. `Think` calls `CalculateFirstPersonView`, then `CalculateRenderView`.
8. `Think` updates frob interactions, weapons, air/water effects, HUD, powerups, damage visuals, animation, and `playerView.CalculateShake`.
9. `idGameLocal::Draw` calls `idPlayerView::RenderPlayerView`, which renders the scene from the previously calculated `renderView_t`.

This means camera construction and weapon presentation happen inside the simulation tick, while actual scene drawing happens later using cached render view data.

## FPS Camera Logic

### Input and View Angles

`idPhysics_Player::SetPlayerInput` stores the command and computes view deltas from the encoded command angle shorts:

- `m_DeltaViewYaw = SHORT2ANGLE(command.angles[1] - m_lastCommandViewYaw)`
- `m_DeltaViewPitch = SHORT2ANGLE(command.angles[0] - m_lastCommandViewPitch)`
- pitch delta is clamped against `pm_minviewpitch` and `pm_maxviewpitch`
- deltas are zeroed when `EIM_VIEW_ANGLE` immobilization is active

`idPlayer::UpdateViewAngles` is the higher-level view angle authority:

- Cinematics, private camera, active camera, heavy influence, and view immobilization preserve current view angles but still update delta angles to avoid snapping when control returns.
- Dead players get fixed pitch/roll values unless third-person death is enabled.
- Normal players derive `TestAngles` from `SHORT2ANGLE(usercmd.angles[i]) + deltaViewAngles[i]`.
- Influence level 3 and turn-hindrance can throttle how quickly view angles follow input.
- `centerView` can interpolate pitch back to zero.
- Pitch is clamped with `pm_maxviewpitch` and `pm_minviewpitch`.
- If leaning, `physicsObj.UpdateLeanedInputYaw(TestAngles)` traces the leaned eye bounds through the proposed yaw change and clamps/blocks yaw that would clip.
- The player entity yaw/roll are set from the final view angles so the body follows the camera direction.

### Eye Position and Lean

`idPlayer::GetEyePosition` starts from the physics origin and adds `idPhysics_Player::GetViewLeanTranslation` when the active physics object is player physics. It then offsets by eye height along the inverse gravity normal.

`idPlayer::GetViewPos` builds the basic first-person camera:

- If `usePeekView` is active, the origin is replaced by `peekEntityViewOrigin`.
- If dead, the camera uses fixed death angles and `GetEyePosition`.
- Otherwise:
  - origin = `GetEyePosition() + viewBob`
  - angles = `viewAngles + viewBobAngles + physicsObj.GetViewLeanAngles() + playerView.AngleOffset()`
  - axis = `angles.ToMat3() * physicsObj.GetGravityAxis()`
  - nodal offsets from `g_viewNodalX` and `g_viewNodalZ` shift the camera from a pure eye point.

Lean is implemented in physics, not in the renderer:

- `LeanMove` uses a cubic Bezier easing curve with control values `{0, 0.02, 0.80, 1}` to interpolate between current and target lean tilt.
- `UpdateLeanAngle` converts the proposed lean amount to a candidate view point with `LeanParmsToPoint`, then traces `m_LeanViewBounds` from the old eye point to the proposed point plus a small 6-unit margin.
- If the trace clips, the lean stops. Door and peek entities get special handling so forward lean can listen or peek through configured openings.
- `UpdateLeanPhysics` computes the view translation and view angle contribution. Side lean mostly becomes roll, forward lean mostly becomes pitch, with a reduced forward lean angle modifier.
- `UpdateLeanedInputYaw` adds a 4-degree lookahead yaw delta and tests a clip model around the leaned eye so the player cannot rotate a leaned camera through walls.

### Bob, Steps, Landings, and Recoil

`BobCycle` produces both visual bob and footstep cadence:

- Horizontal speed is computed by removing gravity-axis velocity from physics velocity.
- Bob resets when airborne, fully underwater, noclipping, idle, or below `MIN_BOB_SPEED`.
- When movement stops during an active bob cycle, a final footstep is played.
- Crouch, walk, run, and creep scale `bobmove`. `bobFrac` comes from `AdjustSpeed` and rises from 0 at walk speed toward 1 at run speed.
- `bobCycle` is treated as a 16-bit wraparound timer. The high bit is `bobFoot`; the lower 15 bits are mapped to `sin(0..PI)` to produce `bobfracsin`.
- A footstep is played when the high bit changes, meaning the player changed feet.
- Velocity contributes pitch and roll through `pm_runpitch` and `pm_runroll`.
- Cyclic bob contributes pitch, roll, and vertical offset through `pm_bobpitch`, `pm_bobroll`, `pm_bobup`, and `pm_headbob_mod`.
- Step-up smoothing uses `physicsObj.HasSteppedUp()` and `physicsObj.GetStepUp()` with `STEPUP_TIME`.
- Landing view dip uses `landChange`, `landTime`, `LAND_DEFLECT_TIME`, and `LAND_RETURN_TIME`.

`idPlayerView::AngleOffset` adds kick angles from weapon recoil or damage. It decays quadratically with remaining kick time and clamps each angle to `[-70, 70]`.

`idPlayerView::CalculateShake` samples sound shake amplitude at `firstPersonViewOrigin` and converts it to random shake angles. `SingleView` multiplies the final render axis by `ShakeAxis` at the last moment so shake does not affect deterministic gameplay state.

### First-Person and Render View

`CalculateFirstPersonView` has two paths:

- Model-view mode reads the `"camera"` joint from the player model, then combines joint transform, model offset, gravity axis, view bob, lean translation, and angle offsets.
- Normal mode calls `GetViewPos` and stores `firstPersonViewOrigin` and `firstPersonViewAxis`.

It also updates audio listener locations. Door/peek leaning can set a secondary listener position so the player can hear through an opening while the camera remains constrained.

`CalculateRenderView` then produces `renderView_t`:

- If a game camera or private camera is active, the camera entity fills `renderView`.
- With stopped time, the cached first-person view is reused.
- Third-person modes call `OffsetThirdPersonView`, which places the camera behind the player, traces an 8x8x8 bounds back to avoid clipping into solids, and aims at a focus point.
- Normal first person uses `firstPersonViewOrigin`, `firstPersonViewAxis`, and `VID_PLAYER_VIEW` so the renderer can suppress first-person body surfaces and allow the view weapon.
- FOV comes from `gameLocal.CalcFov(CalcFov(true), renderView->fov_x, renderView->fov_y)`.

`CalcFov` resolves FOV in this order:

- FX FOV pulsation if `fxFov` is active.
- Influence FOV if set.
- Default FOV if the grabber is holding an object.
- `zoomFov` interpolation if enabled, otherwise `DefaultFov`.
- Final clamp to `[1, 179]`.

`idPlayerView::RenderPlayerView` chooses the draw mode:

- If `g_skipViewEffects` is set, render `SingleView` or `PeekView`.
- If the player is head-underwater, render `DoubleVision`.
- Otherwise render `PeekView` when `usePeekView` is active, else `SingleView`.
- `SingleView` places the sound listener, applies shake, handles portal sky origin updates, calls `gameRenderWorld->RenderScene`, then overlays blobs, tunnel vision, rotoscope, and test postprocess material.

## Walking and Movement Logic

### Speed Selection

`idPlayer::AdjustSpeed` computes `walkSpeed` and `crouchSpeed` for physics:

- Spectator uses `pm_spectatespeed`.
- Noclip uses `pm_noclipspeed`, multiplied by run or creep modifiers.
- Running uses `pm_walkspeed * cv_pm_runmod` when run is held and there is movement input, except ladders.
- Creep can reduce walk or run speed with `cv_pm_creepmod` or `cv_pm_running_creepmod`.
- Crouch speed is usually speed times `cv_pm_crouchmod`.
- Backward running is reduced by `cv_pm_run_backmod`.
- Hinderance and encumbrance clamp speeds to a global max.
- Swimming clamps speed to `pm_walkspeed * cv_pm_max_swimspeed_mod`.
- Powerups and influence can scale the final speed.

The selected speeds are passed into `idPhysics_Player::SetSpeed`.

### Input Scaling

`CmdScale` prevents diagonal movement from exceeding intended max speed:

1. Read `cmd.forwardmove`, `cmd.rightmove`, and `cmd.upmove`.
2. If walking on ground, ignore `upmove` because the crouch key doubles as down movement.
3. Compute the largest absolute component.
4. Compute total vector length.
5. Return `playerSpeed * maxAxis / (127 * totalLength)`.

This gives full speed on a single axis and scales diagonal inputs down instead of allowing `sqrt(2)` faster movement.

### Acceleration

`Accelerate` uses Quake 2-style acceleration:

```text
currentspeed = dot(current.velocity, wishdir)
accelspeed = accel * frametime * (wishspeed - currentspeed)
current.velocity += accelspeed * wishdir
```

The commented "proper way" would accelerate toward a desired velocity vector, but it is disabled because it did not feel right. The active method has a friction-like effect when current speed along the wish direction exceeds desired speed.

### Friction

`Friction` selects a friction coefficient based on movement state:

- spectator: fly friction
- walking on dry ground: ground friction, reduced on slick material
- water: water friction multiplied by water level
- air: air friction
- explicit `forceFriction` overrides the state

If there is no intended movement, friction is multiplied by `PM_STOPFRICTIONMUL`.

The important detail is directional friction. Instead of scaling all velocity, it removes only the component orthogonal to the intended movement direction:

```text
frictionComponent = vel - dot(vel, wishdir) * wishdir
current.velocity -= frictionComponent * friction * frametime
```

This avoids fighting the same direction that `Accelerate` is currently controlling.

### Slide Movement, Collision, and Steps

`SlideMove` is the core collision solver:

- It allows up to 4 bumps and up to 5 clip planes.
- With gravity, it computes end velocity, uses midpoint velocity for movement, and projects onto the ground plane if grounded.
- It seeds the clip plane list with the ground plane and the current normalized velocity.
- If `push` is enabled, it traces a short 5-unit direction ahead, detects moveables, stores push force contact data, and scales player velocity by pushed mass.
- Each bump traces the clip model from current origin to `origin + time_left * velocity`.
- On collision, it optionally tries a step-up path:
  - trace up by `maxStepHeight`
  - trace forward
  - trace down
  - accept full step if clear, or partial step if it advances farther than the original collision
  - update `current.stepUp` and set `PMF_STEPPED_UP`
- It also has a high-framerate curb/slope helper that can temporarily counter gravity and ignore slope behavior when appropriate.
- New collision planes are added and velocity is clipped against them with `OVERCLIP`.
- With two planes, movement follows their crease direction via cross product.
- With too many conflicting planes, velocity stops.
- If `stepDown` is enabled on ground, it traces down by step height and sets `PMF_STEPPED_DOWN` when it finds a walkable surface.

This solver is used by walk, air, water, ladder, rope, spectator, and slide cases with different flags.

### Movement State Machine

`MovePlayer` is the physics coordinator:

1. Set `frametime`, clear walking/ground/climb flags, reset default speed and step flags.
2. Clear `PMF_JUMP_HELD` when the jump key is released, which also allows a future mantle.
3. Return immediately for freeze.
4. Subtract pusher velocity so movement is simulated in the pusher's frame.
5. Compute `viewForward` and `viewRight` from view angles and gravity.
6. Branch early for spectator and noclip.
7. Clear input for dead players.
8. Update water level, ground contact, climbable contact, crouch clip size, timers, mantle timers, and lean.
9. If jump is held, try `PerformMantle`.
10. Select movement handler:
    - dead
    - shouldering animation
    - rope
    - mantle
    - new rope contact
    - ladder
    - water/swim
    - ground walk
    - air
11. Reset swim timer when leaving water, start scheduled shouldering, clear swim weapon immobilization when back on dry ground.
12. Recompute water and ground, restore pusher velocity, clear push velocity, and store last command angles.

### Ground Walking

`WalkMove`:

- Switches to `WaterMove` when deep enough and moving into the ground plane.
- Calls `CheckJump`; if jump starts, transitions to water or air movement.
- Projects view forward/right onto both a gravity-flat plane and the contact ground plane.
- Builds `wishdir` from forward/right input and scales it with `CmdScale`.
- Clamps speed for wading.
- Uses air acceleration during knockback, otherwise ground acceleration.
- Triples acceleration when `playerSpeed` is very low to avoid friction keeping the player stuck.
- Applies acceleration, possible knockback gravity, directional friction, and ground-plane velocity projection.
- Preserves speed over slopes when projection did not reverse direction.
- If horizontal velocity is zero, clears push entity and stops.
- Calls `SlideMove(false, true, true, true)` for no gravity, step up, step down, and pushing.

### Air Movement

`AirMove`:

- Projects view forward/right onto the plane orthogonal to gravity.
- Ignores vertical user input.
- Builds wish velocity from forward/right input.
- Accelerates with `PM_AIRACCELERATE * m_AirAccelerate`.
- Applies directional friction.
- Projects onto a steep ground plane if one exists.
- Calls `SlideMove(true, false, false, false)`.
- Sets `m_bMidAir`.

### Water Movement

`WaterMove`:

- Tracks jump-held state so the player can mantle out of water.
- Immobilizes ranged attacks while swimming.
- With no input and head underwater, applies configurable slow vertical drift along gravity. Crouch intent can hold current height.
- With input, uses view-relative forward/right/up movement.
- Modulates swim velocity with a lead-in, max-speed plateau, and lead-out cycle controlled by swim cvars. This ties swimming speed feel to animation cadence and sound.
- Clamps to `playerSpeed * PM_SWIMSCALE`.
- Accelerates with `PM_WATERACCELERATE`.
- Applies directional friction.
- Projects onto ground plane when walking up underwater slopes.
- Calls `SlideMove(false, true, false, false)`.

### Jumping

`CheckJump`:

- Requires `command.upmove >= 10`, no `PMF_JUMP_HELD`, and no movement timer.
- Clears ground/walking and sets `PMF_JUMP_HELD | PMF_JUMPED`.
- Computes forward jump extra speed from view direction projected off gravity.
- Backward jumps use `cv_tdm_backwards_jump_modifier`.
- Strafing redirects extra speed to view-right or view-left.
- Jump vertical velocity differs for walking, running, and stationary cases through cvars.
- Crouching scales jump velocity with `cv_tdm_crouch_jump_vel`, unless on ladder or rope.
- A stamina factor based on time since last jump clamps repeated jumps down to at least 20 percent.
- Adds vertical velocity plus forward extra speed scaled by stamina.

`CheckRopeJump` is used for rope and ladder detachment. It jumps in a normalized combination of view-forward and up direction.

### Crouching

`CheckDuck`:

- Reads `idPlayer`'s ideal crouch state.
- Dead players use dead height.
- Crouch is disabled on ladder/rope except for specific water and mantle situations.
- Uncrouch traces upward before clearing `PMF_DUCKED`; it will not stand up into a ceiling.
- It sets crouch speed except for ladder/rope.
- It updates lean physics when the clip height changes.

`idPlayer::Move` smooths visible eye height toward crouch, stand, dead, or forced-crouch mantle targets using `pm_crouchrate` scaled by frame time.

### Ladders and Ropes

`RopeMove`:

- Finds a rope body point near the player, moves in the rope's reference frame, removes transverse velocity, and applies rope impulses.
- Attack input can kick or swing the rope based on first-person view axis and movement modifiers.
- The player is translated to a fixed rope distance with collision.
- View yaw can orbit around the rope under specific look-angle conditions.
- Climb up/down comes from forward movement projected against rope direction.
- Speed is capped to `PM_ROPESPEED`, no-input sliding is countered, and detach can happen at top, bottom, jump, or excessive rope motion.

`LadderMove`:

- Detaches on jump or when grounded and walking away.
- Traces toward the climb normal to stick to the surface.
- Tracks climb surface type for speed and sound.
- Slide mode uses `SlideMove(true, false, false, false, cv_pm_ladderSlide_speedLimit)`.
- Desired movement is resolved from view forward, gravity, climb normal, and strafing direction.
- It prevents leaving valid climb extents unless stepping off at the top.
- It accelerates, applies friction, caps vertical/horizontal velocity, counters slide with no input, then calls `SlideMove`.

### Mantling

Mantling is an explicit state machine layered on player physics:

- `PerformMantle` only starts when not already mantling, jump has been released since the last mantle, mantle is not immobilized, and the player is not underwater.
- It can block mantle while carrying or shouldering depending on cvars.
- It traces from eye position forward to find a target.
- `ComputeMantlePathForTarget` validates that a path to the mantle endpoint exists.
- It chooses a start phase from relative eye height, feet height, floor height, obstacle height, falling speed, crouch state, and low/medium obstacle cvars.
- `StartMantle` detaches from rope/climb, immobilizes attack, disables immediate re-mantle, resets forced-crouch handling, plays sounds, can push a mantled moveable, and records start/end path data.
- `UpdateMantleTimers` advances phases as their timers expire:
  - hang -> pull
  - pull -> shift hands
  - shift hands -> push
  - pull fast -> push non-crouched
  - push/push non-crouched -> fix clipping
  - canceling -> not mantling
- When entering fix clipping, velocity is consumed and attack immobilization is cleared after the mantle completes.

## Weapon Logic

The player owns one `idWeapon` entity and drives it through C++ methods and script booleans.

### Player-Side Weapon Coordination

`UpdateWeapon` first ensures the weapon is linked and loaded from the ideal weapon definition. It then routes the frame:

- drag entity active: stop firing, lower weapon, update drag
- GUI active: lower/use weapon as GUI pointer
- grabber selected: update grabber
- normal combat: `Weapon_Combat`
- attack immobilized: stop firing and lower weapon
- hidden weapon: lower weapon
- always call `weapon.GetEntity()->PresentWeapon(showWeaponViewModel)`

`Weapon_Combat`:

- Does nothing during influence, disabled weapons, cinematics, or private camera.
- Raises the weapon if allowed.
- Handles reload script state.
- If `idealWeapon != currentWeapon`, it either catches up network state or lowers the current weapon, swaps weapon definitions when holstered, and raises the new weapon.
- If current weapon is holstered and has no ammo, it can switch to next best weapon or unarmed.
- Tracks `ignoreWeaponAttack` so holding attack through a weapon switch does not immediately fire.
- Attack button calls `FireWeapon`; attack release calls `weapon.EndAttack`.
- Zoom button is used as block in TDM; press calls `BlockWeapon`, release calls `weapon.EndBlock`.
- Updates HUD ammo when weapon state is current.
- Blackjack knockout indication traces from `firstPersonViewOrigin` along `firstPersonViewAxis`.

### Weapon Entity and Scripts

`idWeapon::GetWeaponDef` loads the active weapon declaration:

- ammo required, clip size, low ammo, icon, power ammo
- muzzle kick time, max time, angles, and offset
- hide time and hide distance
- muzzle and strike smoke declarations
- GUI light material
- view model from `model_view`
- world model
- sound spawnargs
- joints: `barrel`, `flash`, `eject`, `guiLight`, `ventLight`
- animation rate overrides and viewmodel offset tuning

`idWeapon` does not run autonomous `Think`; the player calls `PresentWeapon`.

Scripts are hosted by `idThread`:

- `ConstructScriptObject` calls the script constructor.
- `SetState` calls a script function by name, stores the current state, and sets blend frames.
- `UpdateScript` executes the script thread up to 10 state transitions per new frame.
- Script events call back into C++ methods such as projectile creation, projectile launch, melee, reload, animation, light, and ammo events.

### Viewmodel Presentation

`PresentWeapon`:

1. Copies `owner->firstPersonViewOrigin` and `owner->firstPersonViewAxis` into weapon `playerViewOrigin` and `playerViewAxis`.
2. Calls `owner->CalculateViewWeaponPos(viewWeaponOrigin, viewWeaponAxis)`.
3. Applies hide interpolation along local weapon Z for GUI/NPC lowering.
4. Applies `MuzzleRise`, which offsets and rotates the weapon while `kick_endtime` remains active.
5. Sets weapon physics origin and axis, then runs physics so bound attachments update.
6. Updates visuals, script, GUI, and animation.
7. Sets `renderEntity.allowSurfaceInViewID = owner->entityNumber + 1`, making the model visible only in the owning player's view.
8. Enables `weaponDepthHack` to keep the viewmodel from poking into walls.
9. Presents or frees the viewmodel based on `showViewModel`.
10. Updates world-model shadow suppression, nozzle effects, smoke, muzzle flash lights, GUI light, and sound.

`CalculateViewWeaponPos` starts from the already computed first-person view. It adds:

- cvar gun offset (`g_gun_x`, `g_gun_y`, `g_gun_z`)
- movement acceleration lag from `GunAcceleratingOffset`
- bob roll/yaw/pitch from `bobCycle`, `xyspeed`, and `bobfracsin`
- turn lag from `GunTurningOffset`
- landing drop from `landChange`

`GunTurningOffset` averages recent `loggedViewAngles` over weapon-defined sample count, subtracts current angles, scales, and clamps by weapon-defined maximum. `GunAcceleratingOffset` uses recent `loggedAccel` samples with a cosine envelope over weapon-defined offset time.

### Firing, Projectiles, and Melee

`BeginAttack` sets `WEAPON_ATTACK`, updates `lastAttack`, stops hum sounds, and reveals ranged weapon attachments as needed. `EndAttack` clears it and can restart hum.

`Event_LaunchProjectiles`:

- Gets the current weapon inventory item and active projectile definition.
- Checks ammo and clip, consumes ammo, and reduces clip.
- Updates render shader parms for firing effects.
- Uses the `barrel` joint if present and projectile decl requests `launchFromBarrel`; otherwise fires from player view origin/axis.
- Adds muzzle kick time, clamped by max kick time.
- Randomizes spread around the chosen shooting local coordinate system.
- Spawns or reuses a precreated projectile.
- Creates the projectile from `muzzleOrigin` and direction.
- Traces from owner bounds center to player view origin, then from player view origin to muzzle, so shots while leaning around a corner do not lag behind the view.
- Launches projectile with muzzle position, direction, inherited push velocity, fuse offset, launch power, and damage power.
- Spawns brass, muzzle flash light, weapon fire feedback, and smoke.

`Event_Melee`:

- Traces a bounds box from `playerViewOrigin` along `playerViewAxis[0]` by melee distance.
- Uses `MASK_SHOT_RENDERMODEL`.
- Applies melee damage and impulse through the melee definition.
- For knockout weapons, checks AI eye distance against `knockoutRange` and calls `TestKnockoutBlow`.

`idWeapon::ShowCrosshair` always returns false in this source, so TDM intentionally does not show the standard Doom 3 weapon crosshair.

## Practical Takeaways for the Three.js FPS Prototype

- Keep `game.ts` as the coordinator: ingest input, tick physics/camera/weapon, then render. This matches `idPlayer::Think` plus `idGameLocal::Draw`.
- Keep `fps-camera.ts` responsible for view angles, pitch clamp, bob, lean offset, recoil offset, and final camera transform. Dark Mod shows that these offsets should be composed explicitly rather than baked into movement.
- Keep `terrain.ts` responsible for collision queries, ground normals, step height, slide movement, and mode-specific movement helpers. Dark Mod's strongest reusable idea is a shared slide solver used by walk, air, water, ladder, and rope modes.
- Keep `weapon.ts` responsible for viewmodel transform from camera, weapon lag from recent view/movement samples, bob inheritance, recoil, fire events, and muzzle transforms.
- Model the walking loop as: input scale -> desired direction -> acceleration -> directional friction -> ground/air projection -> slide/step collision.
- Add camera bob from final physics velocity, not raw input. Dark Mod also uses bob state to trigger footsteps, which keeps sound and camera motion synchronized.
- Treat crouch height and mantle camera height as smoothed view offsets separate from collision capsule height. Physics can change immediately while camera easing hides hard pops.
- For lean, trace a small eye-space bounds volume before applying both translation and yaw changes. This avoids the common FPS issue where leaning or rotating clips the camera through walls.
