# Phase 05: Weapon Cycle Stubs

This phase creates the structure for weapon change movement without implementing visible lower/raise animations.

## Xonotic Basis

Xonotic weapon states:

- `WS_CLEAR`
- `WS_RAISE`
- `WS_DROP`
- `WS_INUSE`
- `WS_READY`

The important behavior to preserve now is routing weapon change requests through a lifecycle controller. The actual cycle movement can be implemented later.

## Current Code Constraints

There is only one weapon asset today. The cycle system must still support multiple definitions without requiring additional models immediately.

## Tasks

- `TASK-05-01-weapon-definitions-registry.md`
- `TASK-05-02-weapon-inventory.md`
- `TASK-05-03-cycle-controller-stub.md`

## Phase Done Criteria

- Active and pending weapon IDs are represented.
- Next/previous commands route through inventory and cycle controller.
- Weapon lifecycle state exists.
- Switching animation is explicitly stubbed, not half-implemented.

