# TASK-05-02: Weapon Inventory

## Objective

Create a small inventory module that tracks owned weapons and resolves next/previous weapon IDs.

## File To Create

- `src/weapons/WeaponInventory.ts`

## Proposed API

```ts
export class WeaponInventory {
  constructor(weaponIds: string[], activeWeaponId: string);
  getActiveWeaponId(): string;
  getPendingWeaponId(): string | null;
  requestWeapon(id: string): string | null;
  requestNext(): string | null;
  requestPrevious(): string | null;
  commitActiveWeapon(id: string): void;
}
```

## Behavior

- `requestNext` and `requestPrevious` should wrap around.
- Requests for unknown IDs should return `null`.
- With one weapon, next/previous may return the same ID or `null`. Pick one behavior and document it. Recommended: return `null` when the resolved ID equals the active ID so no unnecessary switch starts.
- Inventory should not animate or load models.

## Xonotic Basis

Xonotic tracks selected weapon, switching weapon, and active weapon separately. This inventory owns selection intent but not lifecycle animation.

## Acceptance Criteria

- Inventory can resolve cycle order.
- Active weapon and pending weapon are separate concepts.
- No Three.js imports are needed.

## Validation

```bash
npm run build
```

