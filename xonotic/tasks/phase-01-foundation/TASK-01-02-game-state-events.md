# TASK-01-02: Add Game State And Event Names

## Objective

Create lightweight shared state and event definitions without overbuilding an event system.

## Files To Create

- `src/core/GameState.ts`
- `src/core/Events.ts`

## Proposed `GameState`

```ts
export type GameState = {
  game: {
    running: boolean;
    paused: boolean;
  };
  player: {
    grounded: boolean;
    sprinting: boolean;
  };
  weapons: {
    activeWeaponId: string | null;
    pendingWeaponId: string | null;
    switching: boolean;
  };
};

export function createInitialGameState(): GameState;
```

## Proposed `Events`

```ts
export const Events = {
  WEAPON_SWITCH_REQUESTED: 'weapon:switch-requested',
  WEAPON_SWITCH_STARTED: 'weapon:switch-started',
  WEAPON_SWITCH_COMPLETED: 'weapon:switch-completed',
  PLAYER_GROUNDED_CHANGED: 'player:grounded-changed',
} as const;
```

Do not build a full event bus yet unless implementation needs it. The architecture skill recommends event-driven communication, but this small project can start with typed event names and add a bus only when systems genuinely need decoupled messaging.

## Xonotic Basis

Xonotic keeps selected weapon, switching weapon, active weapon, and viewmodel state separate. This game state stub gives the prototype a place to hold the same categories later.

## Implementation Steps

1. Add state and event files.
2. Do not wire them through `Game` yet unless a later phase needs it.
3. Export precise types so future modules can import them.
4. Re-read the files and confirm they contain no runtime side effects.

## Acceptance Criteria

- State and event files compile.
- No behavior changes.
- Weapon switching concepts are represented in state names.

## Validation

```bash
npm run build
```

