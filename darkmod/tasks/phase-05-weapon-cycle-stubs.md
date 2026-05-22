# Phase 05 - Weapon Change-Cycle Stubs

## Goal

Add the structure needed for future Dark Mod-style weapon lower/raise/switch/reload movement without implementing visible switching behavior yet. The stub should compile, accept requests, and return neutral presentation offsets.

## Current Repo State

- There is one `Weapon` instance.
- There is no inventory, weapon slot list, ammo, current/ideal weapon, lowering, raising, reload, or script-driven state machine.
- `darkmod.md` shows that Dark Mod's weapon flow depends on `idealWeapon`, `currentWeapon`, `PutAway`, `Raise`, `LowerWeapon`, `RaiseWeapon`, `PresentWeapon`, and script booleans.

## Relevant Dark Mod References

- `Weapon_Combat`: handles current vs ideal weapon, lower current, wait for holstered, load new weapon def, and raise.
- `idWeapon::Raise`, `PutAway`, `LowerWeapon`, `RaiseWeapon`: high-level flags and hide interpolation.
- `idWeapon::SetState` and `UpdateScript`: future script-state host model.
- `PresentWeapon`: applies hide offset and presents the weapon every frame.

## Target Interfaces

Add `src/weapon-cycle.ts`:

```ts
export type WeaponCyclePhase =
  | 'idle'
  | 'lowering'
  | 'holstered'
  | 'raising'
  | 'reloading';

export type WeaponCycleOffset = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  visible: boolean;
};

export type WeaponCycleState = {
  phase: WeaponCyclePhase;
  currentSlot: number;
  idealSlot: number;
  phaseTime: number;
};

export class BasicWeaponCycleController implements WeaponCycleController {
  requestSelect(slot: number): void;
  requestNext(): void;
  requestPrevious(): void;
  update(delta: number): void;
  getPresentationOffset(target?: WeaponCycleOffset): WeaponCycleOffset;
  getState(): WeaponCycleState;
}
```

Stub defaults:

- `currentSlot = 0`
- `idealSlot = 0`
- `phase = 'idle'`
- `getPresentationOffset()` returns position zero, rotation zero, visible true.
- `requestSelect`, `requestNext`, and `requestPrevious` update `idealSlot` only and do not change phase in this plan.

## Implementation Steps

1. Create `weapon-cycle.ts` with types and `BasicWeaponCycleController`.
2. Add the controller to `game.ts`.
3. Pass `input.weaponSelect` into controller requests each frame:
   - if `slot !== null`, call `requestSelect(slot)`.
   - if `next`, call `requestNext()`.
   - if `previous`, call `requestPrevious()`.
4. Call `weaponCycle.update(delta)` before `weapon.update`.
5. Pass `weaponCycle.getPresentationOffset()` into `weapon.update`.
6. Do not change visible weapon position from the cycle stub yet.
7. Document future intended phases in comments:
   - idle -> lowering -> holstered -> raising -> idle.
   - reload can be separate or interruptible later.

## Edge Cases

- Clamp slot numbers to the future supported range, initially `0..8`.
- Multiple requests in the same frame should prioritize explicit slot over next/previous.
- The stub must not hide the current weapon.
- The stub must not trigger loading another GLTF yet.
- Do not introduce async behavior in the cycle controller.

## Acceptance Checks

- `npm run build` passes.
- Pressing Q/E or number keys does not throw and does not move/hide the weapon.
- `getState()` reflects request changes for debugging.
- `getPresentationOffset()` remains neutral.
- The controller can be expanded later without changing `Weapon.update` or `Game.animate` signatures.
