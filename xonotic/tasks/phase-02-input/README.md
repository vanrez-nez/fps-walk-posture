# Phase 02: Input Command Pipeline

This phase extracts hardware input from `FpsCamera` and converts it into a per-frame command object.

## Xonotic Basis

Xonotic first turns keyboard/mouse input into `cl.cmd` with movement axes, buttons, view angles, and timing. This phase creates the same boundary locally:

```txt
keyboard/mouse events -> InputSystem -> InputCommand -> player/weapon systems
```

## Current Code Constraints

`src/fps-camera.ts` currently owns:

- `keys`
- pointer lock state
- drag fallback
- keydown/keyup/mouse event listeners
- yaw/pitch mutation
- movement mutation

This phase should remove input ownership from camera code without changing visible controls.

## Tasks

- `TASK-02-01-input-command-type.md`
- `TASK-02-02-pointer-lock-controller.md`
- `TASK-02-03-input-system.md`

## Phase Done Criteria

- Input is readable as a frame command.
- Pointer lock and drag-look still work.
- Weapon next/previous actions exist as command fields.
- Camera/player code no longer needs DOM event listeners.

