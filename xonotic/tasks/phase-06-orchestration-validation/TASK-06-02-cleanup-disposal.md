# TASK-06-02: Cleanup And Disposal Review

## Objective

Make sure the refactored systems can be disposed cleanly and restarted without duplicate listeners or stale scene objects.

## Current Code To Review

- `Game.dispose`
- old `FpsCamera.dispose`
- new `InputSystem.dispose`
- new `PointerLockController.dispose`
- new `WeaponViewModel.dispose`

## Required Cleanup

- Cancel animation frame.
- Remove resize listener.
- Dispose input listeners.
- Dispose pointer lock listeners.
- Remove stats DOM if present.
- Dispose renderer.
- Dispose weapon geometries/materials/textures where practical.
- Do not remove DOM nodes owned by code that did not create them.

## Xonotic Basis

Xonotic has long-running client systems and stateful viewmodels. In this prototype, restart safety means no duplicate event listeners and no leaked Three.js resources after `Game.dispose`.

## Implementation Notes

For Three.js disposal:

- Traverse loaded weapon model.
- Dispose geometries.
- Dispose material maps where safe.
- Dispose materials.
- Clear the weapon group.

## Acceptance Criteria

- Every class that adds listeners has `dispose`.
- `Game.dispose` calls child disposers.
- Recreating `Game` after dispose does not double movement speed or mouse deltas.
- Build passes.

## Validation

```bash
npm run build
```

Optional manual check in browser console:

```js
// Only possible if Game is exposed for testing in a temporary debug path.
game.dispose();
new Game(document.querySelector('#app'));
```

