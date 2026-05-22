# Xonotic FPS Camera, Walking, and Weapon Systems

Source snapshot:

- `external/xonotic` at `c0ec8ca`
- `external/xonotic/data/xonotic-data.pk3dir` at `8066c419f`
- `external/xonotic/darkplaces` at `d93f9c42`

Xonotic is split across two codebases. The top-level `xonotic` repo is mostly a wrapper and build/update shell around component repos. The gameplay code lives in `data/xonotic-data.pk3dir/qcsrc` as QuakeC. The DarkPlaces engine repo supplies C-side input, networking, prediction, collision, and legacy refdef behavior.

## Source Map

Camera and view:

- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/client/view.qc`
  - `CSQC_UpdateView`: main client-side frame view pipeline, lines 1663-1850.
  - `GetCurrentFov`: zoom, sensitivity scaling, velocity zoom, and FOV conversion, lines 488-609.
  - `View_SpectatorCamera`, `View_EventChase`, `CSQC_Demo_Camera`: alternate camera modes, lines 655-878 and 1894-2030.
  - Viewmodel helpers `calc_followmodel_ofs`, `leanmodel_ofs`, `bobmodel_ofs`, `viewmodel_animate`, `viewmodel_draw`, lines 100-366.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/lib/csqcmodel/cl_player.qc`
  - Predicted local player camera setup, smoothing, bobbing, roll, chase camera, and final `VF_ORIGIN`/`VF_ANGLES`, lines 220-665.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/client/hud/crosshair.qc`
  - HUD crosshair rendering, true aim traces, per-weapon crosshair and rings, lines 44-560.
- `external/xonotic/darkplaces/cl_input.c`
  - Key/mouse input to user command, angle clamping, mouse acceleration/filtering, command send, client movement prediction, lines 431-720, 954-1495, 1495-1668, 1771-2110.
- `external/xonotic/darkplaces/view.c`
  - Engine-side refdef, view smoothing, bob, roll, chase camera, viewmodel matrix, lines 512-944. Xonotic has a QuakeC mirror and can call the engine path through `V_CalcRefdef`.

Walking and player physics:

- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/physics/player.qh`
  - Movement variables and input button aliases, lines 15-180.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/physics/player.qc`
  - Physics stats, crouch status, acceleration, air control, jump, jetpack, footsteps, slick checks, lines 44-883.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/ecs/systems/physics.qc`
  - Main physics state machine and shared simulation, lines 10-476.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/ecs/systems/sv_physics.qc`
  - Server-specific helpers, idle monitoring, spectator speed, speed cvar sync.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/physics/movetypes/walk.qc`
  - Walking move, wall collision, step up/down, ground recovery, lines 3-190.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/physics/movetypes/movetypes.qc`
  - Core slide move, plane clipping, push traces, water checks, `_Movetype_ClipVelocity`, lines 119-331 and 639-675.

Weapons:

- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/weapons/weapon.qh`
  - `Weapon` class, weapon slots, state constants, metadata, callbacks, lines 16-186.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/server/weapons/weaponsystem.qh`
  - Weapon tick constants, cooldown fields, attack-finished storage, API declarations, lines 10-76.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/server/weapons/weaponsystem.qc`
  - Server weapon entities, weapon state machine, attack gating, switching, scheduled weapon thinks, lines 33-424 and 470-710.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/weapons/all.qh`
  - Weapon animation fields and `WFRAME` enum, lines 420-439.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/weapons/all.qc`
  - Viewmodel model/tag handling, shot origin alignment/compression, animation messages, muzzle flash messages, lines 289-590 and 644-780.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/wepent.qc`
  - Server-to-client weapon entity property replication, lines 1-190.
- `external/xonotic/data/xonotic-data.pk3dir/qcsrc/common/weapons/weapon/*.qc`
  - Individual weapon behavior such as blaster, machinegun, vortex, mortar, shotgun, hook, etc.

## Frame Pipeline

### Input to user command

DarkPlaces first turns hardware input into a Quake user command:

1. `CL_AdjustAngles` updates keyboard-driven yaw/pitch and clamps pitch/roll to configured bounds (`cl_input.c:431-472`).
2. `CL_Input` clears `cl.cmd.forwardmove`, `sidemove`, and `upmove`, then fills them from movement key states (`cl_input.c:483-524`).
3. Mouse deltas pass through optional mouse acceleration, power/natural acceleration, filtering, and one-frame ignore windows (`cl_input.c:550-669`).
4. In game mode, mouse input either changes movement in strafe mode or updates `cl.viewangles` in mouselook/freelook mode. Zoom scales mouse sensitivity through `cl.viewzoom` and `cl.sensitivityscale` (`cl_input.c:671-718`).
5. `CL_SendMove` copies `cl.viewangles` into `cl.cmd.viewangles`, encodes buttons, jump, crouch, command timing, prediction flags, and network packets (`cl_input.c:1771-2110`).

The server and client both consume the same command shape: movement vector, view angles, buttons, frame time, and sequence number.

### Client view update

`CSQC_UpdateView` in `client/view.qc` is the Xonotic frame-level coordinator:

1. Syncs stats, HUD settings, buttons, viewport, and local player references.
2. Calls `CSQCPlayer_SetCamera`, which positions the camera from the predicted/interpolated local player.
3. Applies spectator, event chase, lockview, warpzone, and orthographic camera overrides as needed.
4. Draws weapon viewmodels before finalizing `view_origin` and `view_angles`, because viewmodels need the current engine view state.
5. Reads `VF_ORIGIN` and `VF_ANGLES` into `view_origin` and `view_angles`, computes forward/right/up vectors, and sets the render scene.
6. Updates FOV, draws world/entities, disables engine crosshair and engine status bar, renders the scene, then draws HUD and custom crosshair.

The normal first-person path is therefore:

`input command -> predicted player -> CSQCPlayer_SetCamera -> CSQC_UpdateView -> viewmodel draw -> scene render -> HUD crosshair`.

## FPS Camera Logic

### Camera source and smoothing

The first-person camera origin starts from the local player entity origin plus view height. The code handles both interpolated server state and client-predicted state in `CSQCPlayer_SetCamera` (`cl_player.qc:573-665`).

Camera smoothing is split into two effects (`cl_player.qc:220-241`):

- Stair smoothing: if the player is grounded, has not teleported, and stair smoothing is enabled, the camera Z approaches the new step height over time instead of snapping immediately. The smoothing is bounded by `PHYS_STEPHEIGHT`.
- View-height smoothing: crouch/stand view height is blended by `cl_smoothviewheight`, so camera height transitions can be gradual.

### Camera angles

Base camera angles come from input. First-person modifiers are applied only when the player is not in a chase camera path:

- Death tilt adds roll over time after death (`cl_player.qc:269-280`).
- Punch angle and punch vector add recoil/damage offsets (`cl_player.qc:557-564`).
- Roll is computed from lateral velocity projected onto the view-right vector, clamped by `cl_rollangle` and `cl_rollspeed` (`cl_player.qc:423-440`).
- Optional idle sway adds independent sine waves to pitch, yaw, and roll (`cl_player.qc:282-297`).

### View bob

Xonotic has view bob on the camera and separate bob/follow/lean on the weapon model.

Camera bob is in `CSQCPlayer_ApplyBobbing` (`cl_player.qc:314-421`):

- Vertical bob:
  - Active only if `cl_bob` and `cl_bobcycle` are non-zero.
  - Uses XY speed, ignoring vertical speed, bounded by `cl_bob_velocity_limit`.
  - Builds a sine cycle from `time / cl_bobcycle`.
  - `cl_bobup` changes where the cycle reaches its peak, stretching the up/down phase asymmetrically.
  - Optional height traces above and below the camera reduce bob amplitude near ceilings, floors, or water boundaries.
  - Final offset is `speed * cl_bob`, blended as 30 percent constant plus 70 percent sine cycle, then added to camera Z.
- Horizontal bob:
  - Uses a cosine cycle from `cl_bob2cycle`.
  - Maintains `bob2_smooth`, which is 1 while grounded and decays toward 0 after leaving ground or while holding jump. This avoids a hard twitch during bunny hopping.
  - Projects velocity onto view-forward and view-right, then intentionally crosses them: forward speed produces side sway and strafe speed produces forward sway.
- Fall bob:
  - While airborne, records downward velocity if it exceeds `cl_bobfallminspeed`.
  - On landing, decays a swing value by `cl_bobfallcycle * frametime`.
  - Adds `sin(pi * swing) * stored_fall_speed` to camera Z.

The DarkPlaces engine has a parallel implementation in `view.c:708-912`, including classic Quake bobbing and viewmodel matrices. Xonotic can call this via `V_CalcRefdef`, but the QuakeC path mirrors the important behavior.

### FOV and zoom

`GetCurrentFov` (`client/view.qc:488-609`) owns the active FOV:

- Starts from the requested base FOV.
- Applies zoom based on input, weapon-specific zoom direction, spawn zoom, scroll zoom, zoom speed, and zoom factor.
- Applies `setsensitivityscale(current_viewzoom ** (1 - zoomsensitivity))`, so mouse sensitivity changes with zoom in a controlled way.
- Optionally applies velocity zoom. It computes player speed, optionally in the view-forward direction, smooths it over `cl_velocityzoom_time`, maps speed into a range, and exponentially turns that into a zoom multiplier.
- Converts the vertical-ish base FOV into separate X/Y FOV using the viewport aspect ratio.

### Chase, spectator, and demo cameras

Although the requested focus is FPS camera, Xonotic keeps all camera modes in the same update path:

- `View_SpectatorCamera` toggles chase behavior depending on spectator camera mode (`client/view.qc:655-726`).
- `WantEventchase` and `View_EventChase` switch from first-person to an event/death/vehicle chase camera when needed. The camera traces backward from the player to avoid clipping through walls, smooths the chase distance, and applies custom vehicle/event offsets (`client/view.qc:730-878`).
- `CSQC_Demo_Camera` is its own free/chase camera system for demos. It smooths angles and offsets, supports mouse look and movement vectors, and writes final `VF_ANGLES`/`VF_ORIGIN` (`client/view.qc:1894-2030`).

### Viewmodel motion

The weapon model is not simply parented to the camera. Xonotic layers several procedural offsets:

- `viewmodel_draw` (`client/view.qc:294-366`) chooses the weapon model, sets alpha/glow/team colors, drives idle/raise/drop animation, and applies procedural animation before setting the final origin.
- `calc_followmodel_ofs` (`client/view.qc:113-165`) computes a velocity-derived gun offset:
  - Uses player velocity, either in world axes or transformed into view-local axes.
  - Bounds sudden velocity changes by `cl_followmodel_limit`.
  - Low-pass filters average velocity.
  - Converts velocity to an offset using follow speed constants.
  - High-pass then low-pass filters the offset to keep quick acceleration-like changes without long-term drift.
  - Converts back through view axes if needed.
- `leanmodel_ofs` (`client/view.qc:167-201`) computes angular weapon lean:
  - Uses difference between current and previous view angles.
  - Handles wraparound at 360 degrees.
  - Scales pitch/yaw by lean speed, high-pass/low-pass filters the result, and clamps by lean limits.
- `bobmodel_ofs` (`client/view.qc:203-255`) adds weapon-only bob:
  - Active while grounded, but fades in/out with `bobmodel_scale`.
  - Smooths XY speed with an exponential factor `1 - exp(-frametime / avg_time)`.
  - Adds side motion with `sin(s)` and vertical motion with `cos(2s)`.

Important separation: camera bob changes `VF_ORIGIN`; weapon follow/lean/bob changes only the viewmodel entity. This is useful for keeping aiming stable while still making the weapon feel responsive.

### Crosshair and true aim

The engine crosshair is disabled in `CSQC_UpdateView` (`client/view.qc:1838`). Xonotic draws its own crosshair in `client/hud/crosshair.qc`.

Crosshair position:

- In first-person, the crosshair projects `view_origin + max_shot_distance * view_forward` to screen (`crosshair.qc:290-292`).
- In chase camera, it can trace from the player origin along `view_forward`, project the hit position, and fade the local player alpha if the camera ray intersects the player (`crosshair.qc:262-289`).
- Viewloc/free-aim modes use the viewloc mouse position.

True aim:

- `TrueAimCheck` traces from camera center to get a target point (`crosshair.qc:71-154`).
- It decompresses the server-provided weapon shot origin from `STAT(SHOTORG)`.
- It converts weapon muzzle offsets into camera-space using `view_right` and `view_up`.
- It nudges from weapon origin forward, then traceboxes from the weapon muzzle to the true aim point.
- Hit type is classified as world, obstruction, teammate, or enemy. This feeds crosshair color/blur/scale behavior.

This is the key reason Xonotic can display an accurate crosshair even when the visual muzzle is offset from the camera center.

## Walking and Player Movement

### Server-authoritative and client-predicted split

The server authoritative path is:

`SV_PlayerPhysics -> sys_phys_update -> sys_phys_simulate -> _Movetype_Physics_Walk/_Movetype_FlyMove`.

Relevant functions:

- `SV_PlayerPhysics` and `CSQC_ClientMovement_PlayerMove_Frame` call `sys_phys_update` with input frame time (`player.qc:857-883`).
- `sys_phys_update` decides movement mode: frozen, blocked, noclip/fly, water, ladder, jetpack, grounded, slick, or air (`physics.qc:10-183`).
- `sys_phys_simulate` computes wish velocity, acceleration, ground/air/water movement (`physics.qc:197-476`).
- `_Movetype_Physics_Walk` performs actual walking collision, stepping, and ground checks (`walk.qc:3-190`).

DarkPlaces mirrors enough of this client-side for prediction:

- `CL_ClientMovement_Replay` replays unsatisfied user commands after the last acknowledged server move (`cl_input.c:1607-1668`).
- `CL_ClientMovement_PlayerMove_Frame` splits moves longer than 50 ms into two submoves for QuakeWorld-style stability (`cl_input.c:1586-1605`).
- `CL_ClientMovement_Physics_Walk`, `CL_ClientMovement_Physics_Swim`, `CL_ClientMovement_Move`, and acceleration helpers mirror the physics (`cl_input.c:954-1495`).

### Movement variables

`player.qh` maps server cvars/stats into movement macros such as:

- `PHYS_ACCELERATE`
- `PHYS_AIRACCELERATE`
- `PHYS_FRICTION`
- `PHYS_STOPSPEED`
- `PHYS_MAXSPEED`
- `PHYS_MAXAIRSPEED`
- `PHYS_JUMPVELOCITY`
- `PHYS_STEPHEIGHT`

`Physics_UpdateStats` populates the networked movement stats from cvars and modifiers (`player.qc:44-151`). The client loads them through `CL_UpdateMoveVars` (`cl_input.c:1495-1584`).

### Status update: crouch, water, blocked, slick

Before movement, `PM_ClientMovement_UpdateStatus` updates player shape and environment (`player.qc:170-232`):

- Crouch can be blocked by hook, vehicles, frozen/dead states, viewloc rules, and mutators.
- Entering crouch sets `FL_DUCKED`, crouch view offset, and crouch bbox.
- Leaving crouch first traceboxes the standing bbox; if blocked, the player remains ducked.
- Water state is refreshed through `_Movetype_CheckWater`.

Other prechecks:

- `PM_check_frozen` clamps or zeros movement when frozen (`player.qc:649-662`).
- `PM_check_blocked` handles chat/minigame/server-blocked movement (`player.qc:723-733`).
- `PM_check_slick` traces below the player for Q3 slick surface flags (`player.qc:710-720`).
- `PM_check_hitground` and `PM_Footsteps` trigger landing and footstep effects based on grounded state, velocity, crouch, timing, and surface flags (`player.qc:664-708`).

### Wish velocity

In `sys_phys_simulate`, movement intent is turned into a wish velocity (`physics.qc:249-307`):

- For ground and normal air movement, the code uses yaw-only angles: pitch does not make walking fly upward/downward.
- For non-2D movement modes, full view angles can contribute.
- `wishvel = forward * movement.x + right * movement.y + z/up movement`.
- `wishspeed = length(wishvel)`.
- `wishdir = wishvel / wishspeed`, with a zero vector fallback.
- `wishspeed` is clamped to the current mode max speed.

Water and ladder movement adjust this:

- Water can drift down when no input exists, move down on crouch, or swim upward while holding jump.
- Ladders/viewloc can redirect vertical movement and clamp movement to entity speed.

### Ground movement algorithm

Ground movement in `sys_phys_simulate` (`physics.qc:424-470`) follows classic Quake acceleration with Xonotic friction improvements:

1. If ducked, halve wish speed.
2. Choose friction. Slick surfaces use `PHYS_FRICTION_SLICK`; otherwise use normal friction.
3. Apply friction to current velocity:
   - If speed is above stop speed, use a geometric friction form based on `PHYS_FRICTION_REPLICA_DT`.
   - Around the transition between high-speed geometric friction and low-speed stop-speed friction, the code computes a subframe-correct transition.
   - Below stop speed, use a linear stop-speed friction term.
4. Accelerate along `wishdir`:
   - `addspeed = wishspeed - dot(velocity, wishdir)`
   - `accelspeed = min(accel * dt * wishspeed, addspeed)`
   - `velocity += accelspeed * wishdir`

The C prediction mirror uses the simpler legacy form:

`scale = 1 - dt * friction * (speed < stopspeed ? stopspeed / speed : 1)`, then accelerates by the same `addspeed`/`accelspeed` formula (`cl_input.c:1362-1400`).

### Air movement algorithm

Air movement is in `sys_phys_simulate` (`physics.qc:309-371`) with helper algorithms in `player.qc`.

Core steps:

1. Clamp wish speed to max air speed.
2. Halve wish speed if ducked.
3. Start from `PHYS_AIRACCELERATE` and `PHYS_AIRACCEL_QW`.
4. If moving against current velocity, optionally apply airstop acceleration.
5. Detect strafe intent with `IsMoveInDirection`, which maps the movement input vector to a triangular 0..1 value around a target angle (`player.qc:154-160`).
6. If configured, geometrically interpolate max air strafe speed and strafe acceleration with `GeomLerp`.
7. Choose either Warsow-style bunny turn acceleration or the Quake-style `PM_Accelerate`.
8. If enabled, apply CPMA-style air control after acceleration.

`PM_Accelerate` (`player.qc:280-341`) is the central Quake/Xonotic air acceleration helper:

- Splits current velocity into:
  - `vel_straight`: component along `wishdir`.
  - `vel_perpend`: perpendicular XY component.
  - `vel_z`: preserved vertical component.
- Computes `step = accel * dt * wishspeed0`.
- Computes forward/backward possible XY speeds using QuakeWorld-style `accelqw`.
- Applies side friction to perpendicular velocity. Negative side friction is treated specially: it only removes enough sideways speed to avoid exceeding what braking could allow.
- Recombines perpendicular and straight components.
- Optionally clamps XY speed using stretch factor or airspeed limit.

`CPM_PM_Aircontrol` (`player.qc:234-268`) adds direction control while airborne:

- Only applies in allowed movement directions.
- Removes vertical velocity temporarily.
- Normalizes current horizontal velocity.
- Requires positive dot product with `wishdir`; it does not let the player turn while slowing down.
- Scales control by `32 * aircontrol * dot^power * dt`.
- Applies a penalty for sideways component, normalizes, restores original speed and vertical velocity.

`PM_AirAccelerate` (`player.qc:343-375`) implements Warsow bunny acceleration:

- If wish speed is much higher than current speed, raises it gradually by air-forward acceleration.
- Otherwise derives target speed from bunny top speed and bunny acceleration.
- Accelerates toward `wishvel - curvel`, capped by turn acceleration.
- Can dampen backwards acceleration through `backtosideratio`.

### Jump logic

`PlayerJump` (`player.qc:386-498`) handles ground, water, held jump, and velocity caps:

- Blocks jump while frozen, chatting, in minigames, or server-blocked.
- Uses crouch jump velocity if crouched and configured.
- Water jump/swim cases set upward velocity directly.
- Prevents repeated jumps while the jump button is held via `JUMP_HELD`/can-jump logic.
- Supports doublejump mode depending on flags.
- Applies min/max jump speed caps, with ramp exceptions.
- Applies landing friction if the player jumps shortly after landing and the surface is not slick.
- Adds jump velocity, clears on-ground/slick state, records jump-held, then triggers animation/sound server-side.

`CheckWaterJump` and `CheckPlayerJump` add Quake-style water ledge jumps and jetpack activation (`player.qc:500-577`).

### Collision, sliding, and stepping

The actual move uses swept box traces and plane clipping.

`_Movetype_FlyMove` (`movetypes.qc:119-331`):

- Applies gravity, optionally as a half-step before and after movement.
- Repeats up to `MAX_CLIP_PLANES` bumps.
- Pushes the player by `velocity * time_left` using tracebox collision.
- If the trace hits a floor-like plane (`normal.z > 0.7`), marks the player on ground and stores the ground entity.
- If blocked by a wall and stepheight mode is enabled, it tries an immediate step: push up by stepheight, push forward, then push down.
- Stores collision planes and clips velocity along them.
- If multiple planes block movement, tries to move along a crease using the cross product of two planes.
- Stops velocity when it points against the original velocity to avoid tiny oscillations in corners.
- Restores original velocity for waterjump/wallclip special cases.

`_Movetype_ClipVelocity` (`movetypes.qc:639-648`) is simple plane rejection:

- Subtract the velocity component along the collision normal.
- Snap very small components to zero.

`_Movetype_Physics_Walk` (`walk.qc:3-190`) wraps the slide move with walking-specific behavior:

- Saves starting origin, velocity, and grounded state.
- Runs `_Movetype_FlyMove` with gravity and optional stepheight.
- If no floor was found but a trace just below finds one, recovers ground state.
- If no floor remains, clears on-ground.
- If horizontal movement was blocked, attempts a full step-up path:
  - Restore start position.
  - Push up by `PHYS_STEPHEIGHT`.
  - Move forward with zero vertical velocity.
  - Reject if no XY progress was made.
  - Push down to find the new floor.
- Applies wall friction when stepping is rejected and wall friction is configured.
- Performs step-down if enabled, moving down by step height plus vertical velocity over frame time, accepting only floor-like planes.

This is the part most relevant to a Three.js controller: the "feel" comes from Quake acceleration, but the "walkability" comes from swept-box slide movement plus step-up/step-down traces.

## Weapon System

### Organization

Weapons are registry objects (`Weapon`) with data fields and behavior callbacks (`weapon.qh:42-186`). Important methods:

- `wr_setup`: initialize weapon-specific state on equip.
- `wr_think`: per-frame weapon behavior and attack handling.
- `wr_checkammo1` / `wr_checkammo2`: primary/secondary ammo checks.
- `wr_reload`: reload handling.
- `wr_viewmodel`: client-specific viewmodel override.
- `wr_zoom` / `wr_zoomdir`: weapon-specific zoom/reticle behavior.

Each weapon implementation lives in `common/weapons/weapon/*.qc` and calls shared helpers such as `weapon_prepareattack`, `weapon_thinkf`, `W_DecreaseAmmo`, projectile spawn helpers, and muzzle flash helpers.

### Weapon state machine

Weapon entity state constants are declared in `weapon.qh:27-39`:

- `WS_CLEAR`: no weapon selected.
- `WS_RAISE`: weapon raise/selecting.
- `WS_DROP`: weapon deselecting.
- `WS_INUSE`: active firing/use.
- `WS_READY`: idle and ready.

Animation frames are declared in `all.qh:431-439`:

- `WFRAME_DONTCHANGE`
- `WFRAME_FIRE1`
- `WFRAME_FIRE2`
- `WFRAME_IDLE`
- `WFRAME_RELOAD`

The server runs `W_WeaponFrame` (`weaponsystem.qc:470-659`) each frame:

1. Reads primary/secondary attack buttons.
2. Applies game-wide weapon-use restrictions.
3. Handles locked weapon state.
4. Resolves requested weapon switch.
5. If switching from ready, starts drop animation and schedules `w_clear`.
6. If clear and a new weapon is selected, sets weapon metadata, calls `wr_setup`, starts raise state, and schedules `w_ready`.
7. Runs up to `W_TICSPERFRAME` weapon logic ticks per server frame (`weaponsystem.qh:10-13`), reducing frame-rate dependency for fast weapons.
8. Handles offhand/hook logic before normal weapon logic.
9. Calls current weapon `wr_think`.
10. Calls scheduled `weapon_think` when `weapon_nextthink` is reached.

### Attack gating and scheduling

`weapon_prepareattack_check` and `weapon_prepareattack_do` (`weaponsystem.qc:241-365`) centralize attack rules:

- Ammo must pass the weapon's primary/secondary check unless unlimited ammo applies.
- Firing is blocked before match start, during race penalties, timeouts, switching, non-ready states, or unfinished previous attacks.
- `ATTACK_FINISHED` stores cooldown per weapon and per slot when `INDEPENDENT_ATTACK_FINISHED` is enabled (`weaponsystem.qh:34-41`).
- Attack time is scaled by `W_WeaponRateFactor`.
- Continuous fire can reset stale attack timers if the player paused longer than about 1.5 weapon frames.
- `bulletcounter` increments for weapon logic.

`weapon_thinkf` (`weaponsystem.qc:371-424`) schedules the next weapon callback and animation:

- Stores the `WFRAME`.
- Scales delay by weapon rate factor.
- Guards against stale `weapon_nextthink`.
- Sends a `wframe` net message to the owning client/spectators.
- Starts player upper-body shoot/melee animation for fire frames.

### Viewmodel, shot origin, and muzzle flash

`CL_WeaponEntity_SetModel` (`all.qc:289-528`) handles the shared weapon model conventions:

- `h_*.iqm` is the animated first-person/control model.
- `v_*.md3` is the visible weapon model, either attached to an invisible `h_` model through a `weapon` tag or used by itself.
- `g_*.md3` is the pickup model.
- `shot` / `tag_shot` defines muzzle/shot origin.
- `shell` / `tag_shell` defines casing ejection origin.
- `handle` / `tag_handle` is used to align muzzle flashes when the visible and animated models differ.

The function writes:

- `movedir`: adjusted shot origin.
- `movedir_aligned`: shot origin after gun alignment.
- `view_ofs`: offset applied to align the viewmodel with the shot origin.
- `spawnorigin`: server-side casing origin.
- animation vectors for fire/idle/reload.

Shot origin is compressed into `STAT(SHOTORG)` on the server, then decompressed by clients for crosshair true-aim and visual muzzle calculations (`all.qc:487-515`, `crosshair.qc:125-140`).

Muzzle flashes are split:

- Server sends world/exterior effects to everyone except the shooter and sends a weapon-specific temp message to shooter/spectators (`all.qc:715-740`).
- Client receives `w_muzzleflash`, chooses third-person server position or first-person viewmodel position, and attaches a flash model to the shot tag if available (`all.qc:742-780`).

### Weapon entity replication

`wepent.qc` replicates weapon state to client viewmodels:

- Selected weapon, switching weapon, active weapon.
- Alpha, skin, gun alignment.
- Charge/ammo/clip values for crosshair rings and weapon UI.
- Weapon-specific fields such as Vortex charge, Arc heat, Hagar load, Minelayer mine count.

The replicated data updates `viewmodels[slot]` on the client (`wepent.qc:8-79`, `174-190`), while `wframe` messages update animation state (`all.qc:533-590`).

## Algorithms Worth Porting to This Three.js Prototype

For `fps-camera.ts`:

- Use yaw/pitch input as authoritative camera angle.
- Keep camera origin as player body origin plus smoothed view height.
- Add stair smoothing only on grounded state and reset after teleport/large correction.
- Add optional bob as a camera offset, but keep aim direction independent of bob.
- Keep zoom sensitivity scaling separate from FOV interpolation.

For `terrain.ts`:

- Use a swept capsule or swept AABB; Xonotic uses tracebox.
- Maintain an on-ground flag from floor normals above about `0.7`.
- Implement slide movement with a small list of clip planes.
- Add step-up by trying up, forward, down; add step-down after walking off small drops.
- Snap tiny velocity components to zero after plane clipping.

For `weapon.ts`:

- Treat the weapon viewmodel as its own object under the camera, not as the camera itself.
- Keep three procedural layers independent:
  - velocity follow offset,
  - angle lean offset,
  - weapon bob offset.
- Use high-pass + low-pass filtering for follow/lean so only quick changes affect the weapon and long-term drift decays.
- Keep muzzle/shot origin data separate from visual model origin. The crosshair should be camera-centered, while projectiles or muzzle flashes can use the model's muzzle offset.

For `game.ts`:

- Coordinate the fixed order:
  - collect input,
  - simulate movement,
  - update camera from player state,
  - update weapon viewmodel from camera/player velocity,
  - render terrain/world,
  - draw HUD/crosshair.
- Keep movement and weapon logic decoupled. Xonotic's `CSQC_UpdateView` aggregates many systems, but the actual movement, camera smoothing, crosshair, and weapon state logic live in separate modules.
