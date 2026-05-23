export const FIRE_SELECTOR_LABELS = {
  safe: 'Safe',
  singleShot: 'Single-shot',
  semiAutomatic: 'Semi-automatic',
  burstFire: 'Burst fire',
  fullyAutomatic: 'Fully automatic',
} as const;

export type FireSelectorMode = keyof typeof FIRE_SELECTOR_LABELS;

export type WeaponAmmunitionConfig = {
  autoReloadOnEmpty?: boolean;
  magazineCapacity: number;
  reloadTimeSeconds: number;
  reserveRounds: number;
  startingMagazineRounds?: number;
  startingReserveRounds?: number;
};

export type WeaponFireModeConfig = {
  burstCount?: number;
  completeBurstAfterTriggerRelease?: boolean;
  fireIntervalVarianceRatio?: number;
  mode: FireSelectorMode;
  roundsPerMinute: number;
};

export type WeaponTimingVarianceConfig = {
  fireIntervalRatio?: number;
  reloadTimeSeconds?: number;
};

export type WeaponMechanicsConfig = {
  ammunition: WeaponAmmunitionConfig;
  defaultFireMode: FireSelectorMode;
  displayName: string;
  supportedFireModes: readonly WeaponFireModeConfig[];
  timingVariance?: WeaponTimingVarianceConfig;
};

export type WeaponMechanicEvent =
  | WeaponTriggerEvent
  | WeaponFireSelectorEvent
  | WeaponRoundFiredEvent
  | WeaponDryFireEvent
  | WeaponSafetyEvent
  | WeaponReloadStartedEvent
  | WeaponReloadCompletedEvent;

export type WeaponMechanicsState = {
  displayName: string;
  fireCooldownSeconds: number;
  fireSelectorMode: FireSelectorMode;
  fireSelectorName: string;
  isReloading: boolean;
  magazineCapacity: number;
  magazineRounds: number;
  reloadRemainingSeconds: number;
  reserveRounds: number;
  reserveCapacity: number;
  shotSequence: number;
  supportedFireModes: readonly FireSelectorMode[];
  triggerHeld: boolean;
};

type WeaponEventBase = {
  fireSelectorMode: FireSelectorMode;
  fireSelectorName: string;
  magazineRounds: number;
  reserveRounds: number;
  shotSequence: number;
  weaponName: string;
};

type WeaponTriggerEvent = WeaponEventBase & {
  type: 'weapon:trigger-pulled' | 'weapon:trigger-released';
};

type WeaponFireSelectorEvent = WeaponEventBase & {
  previousFireSelectorMode: FireSelectorMode;
  previousFireSelectorName: string;
  type: 'weapon:fire-selector-changed';
};

type WeaponRoundFiredEvent = WeaponEventBase & {
  nextRoundIntervalSeconds: number;
  roundsPerMinute: number;
  type: 'weapon:round-fired';
};

type WeaponDryFireEvent = WeaponEventBase & {
  type: 'weapon:dry-fire';
};

type WeaponSafetyEvent = WeaponEventBase & {
  type: 'weapon:safety-engaged';
};

type WeaponReloadStartedEvent = WeaponEventBase & {
  reason: 'empty-magazine' | 'manual';
  reloadDurationSeconds: number;
  type: 'weapon:reload-started';
};

type WeaponReloadCompletedEvent = WeaponEventBase & {
  loadedRounds: number;
  type: 'weapon:reload-completed';
};

type NormalizedWeaponMechanicsConfig = {
  ammunition: Required<WeaponAmmunitionConfig>;
  defaultFireMode: FireSelectorMode;
  displayName: string;
  fireModes: Map<FireSelectorMode, Required<WeaponFireModeConfig>>;
  supportedFireModes: FireSelectorMode[];
  timingVariance: Required<WeaponTimingVarianceConfig>;
};

const DEFAULT_FIRE_INTERVAL_VARIANCE_RATIO = 0;
const DEFAULT_RELOAD_VARIANCE_SECONDS = 0;
const MIN_RELOAD_SECONDS = 0.01;
const MIN_ROUNDS_PER_MINUTE = 1;

export class WeaponMechanicsController {
  private readonly config: NormalizedWeaponMechanicsConfig;

  private burstRoundsRemaining = 0;
  private dryFireNotifiedThisPull = false;
  private fireCooldownSeconds = 0;
  private fireSelectorMode: FireSelectorMode;
  private isReloading = false;
  private magazineRounds: number;
  private reloadRemainingSeconds = 0;
  private reserveRounds: number;
  private shotSequence = 0;
  private triggerHeld = false;

  constructor(config: WeaponMechanicsConfig) {
    this.config = normalizeConfig(config);
    this.fireSelectorMode = this.config.defaultFireMode;
    this.magazineRounds = this.config.ammunition.startingMagazineRounds;
    this.reserveRounds = this.config.ammunition.startingReserveRounds;
  }

  update(delta: number, triggerPressed: boolean): WeaponMechanicEvent[] {
    const safeDelta = Math.max(delta, 0);
    const triggerPulled = triggerPressed && !this.triggerHeld;
    const triggerReleased = !triggerPressed && this.triggerHeld;
    const events: WeaponMechanicEvent[] = [];

    this.fireCooldownSeconds = Math.max(0, this.fireCooldownSeconds - safeDelta);

    if (triggerPulled) {
      events.push(this.createTriggerEvent('weapon:trigger-pulled'));
    }

    if (triggerReleased) {
      this.burstRoundsRemaining = 0;
      this.dryFireNotifiedThisPull = false;
      events.push(this.createTriggerEvent('weapon:trigger-released'));
    }

    this.triggerHeld = triggerPressed;

    if (this.isReloading) {
      this.updateReload(safeDelta, events);
      return events;
    }

    if (triggerPulled && this.fireSelectorMode === 'safe') {
      events.push(this.createSafetyEvent());
      return events;
    }

    if (this.magazineRounds <= 0 && triggerPulled) {
      this.handleEmptyMagazine(events, 'manual');
      return events;
    }

    const modeConfig = this.currentModeConfig;

    if (modeConfig.mode === 'singleShot' || modeConfig.mode === 'semiAutomatic') {
      if (triggerPulled) {
        this.tryFireRound(modeConfig, events);
      }
    } else if (modeConfig.mode === 'burstFire') {
      if (triggerPulled) {
        this.burstRoundsRemaining = modeConfig.burstCount;
      }

      if ((triggerPressed || modeConfig.completeBurstAfterTriggerRelease) && this.burstRoundsRemaining > 0) {
        const fired = this.tryFireRound(modeConfig, events);

        if (fired) {
          this.burstRoundsRemaining -= 1;
        }
      }
    } else if (modeConfig.mode === 'fullyAutomatic' && triggerPressed) {
      this.tryFireRound(modeConfig, events);
    }

    return events;
  }

  requestReload(): WeaponMechanicEvent[] {
    const events: WeaponMechanicEvent[] = [];
    this.startReload('manual', events);

    return events;
  }

  setFireSelectorMode(mode: FireSelectorMode): WeaponMechanicEvent[] {
    const events: WeaponMechanicEvent[] = [];

    if (mode === this.fireSelectorMode || !this.config.fireModes.has(mode)) {
      return events;
    }

    const previousFireSelectorMode = this.fireSelectorMode;
    const previousFireSelectorName = FIRE_SELECTOR_LABELS[previousFireSelectorMode];

    this.fireSelectorMode = mode;
    this.burstRoundsRemaining = 0;
    events.push({
      ...this.createEventBase(),
      previousFireSelectorMode,
      previousFireSelectorName,
      type: 'weapon:fire-selector-changed',
    });

    return events;
  }

  cycleFireSelectorMode(direction = 1): WeaponMechanicEvent[] {
    const modes = this.config.supportedFireModes;
    const currentIndex = modes.indexOf(this.fireSelectorMode);
    const nextIndex = positiveModulo(currentIndex + Math.sign(direction || 1), modes.length);

    return this.setFireSelectorMode(modes[nextIndex]);
  }

  getState(): WeaponMechanicsState {
    return {
      displayName: this.config.displayName,
      fireCooldownSeconds: this.fireCooldownSeconds,
      fireSelectorMode: this.fireSelectorMode,
      fireSelectorName: FIRE_SELECTOR_LABELS[this.fireSelectorMode],
      isReloading: this.isReloading,
      magazineCapacity: this.config.ammunition.magazineCapacity,
      magazineRounds: this.magazineRounds,
      reloadRemainingSeconds: this.reloadRemainingSeconds,
      reserveCapacity: this.config.ammunition.reserveRounds,
      reserveRounds: this.reserveRounds,
      shotSequence: this.shotSequence,
      supportedFireModes: this.config.supportedFireModes,
      triggerHeld: this.triggerHeld,
    };
  }

  private get currentModeConfig() {
    const modeConfig = this.config.fireModes.get(this.fireSelectorMode);

    if (modeConfig === undefined) {
      throw new Error(`Missing fire mode config for ${this.fireSelectorMode}.`);
    }

    return modeConfig;
  }

  private tryFireRound(modeConfig: Required<WeaponFireModeConfig>, events: WeaponMechanicEvent[]) {
    if (this.fireCooldownSeconds > 0) {
      return false;
    }

    if (this.magazineRounds <= 0) {
      this.handleEmptyMagazine(events, 'empty-magazine');
      return false;
    }

    this.magazineRounds -= 1;
    this.shotSequence += 1;

    const nextRoundIntervalSeconds = this.getRoundInterval(modeConfig);
    this.fireCooldownSeconds = nextRoundIntervalSeconds;
    this.dryFireNotifiedThisPull = false;
    events.push({
      ...this.createEventBase(),
      nextRoundIntervalSeconds,
      roundsPerMinute: modeConfig.roundsPerMinute,
      type: 'weapon:round-fired',
    });

    if (this.magazineRounds <= 0 && this.config.ammunition.autoReloadOnEmpty) {
      this.startReload('empty-magazine', events);
    }

    return true;
  }

  private handleEmptyMagazine(events: WeaponMechanicEvent[], reloadReason: 'empty-magazine' | 'manual') {
    if (!this.dryFireNotifiedThisPull) {
      events.push(this.createDryFireEvent());
      this.dryFireNotifiedThisPull = true;
    }

    if (this.config.ammunition.autoReloadOnEmpty) {
      this.startReload(reloadReason, events);
    }
  }

  private startReload(reason: 'empty-magazine' | 'manual', events: WeaponMechanicEvent[]) {
    if (this.isReloading || this.magazineRounds >= this.config.ammunition.magazineCapacity || this.reserveRounds <= 0) {
      return;
    }

    this.burstRoundsRemaining = 0;
    this.fireCooldownSeconds = 0;
    this.isReloading = true;
    this.reloadRemainingSeconds = this.getReloadDuration();
    events.push({
      ...this.createEventBase(),
      reason,
      reloadDurationSeconds: this.reloadRemainingSeconds,
      type: 'weapon:reload-started',
    });
  }

  private updateReload(delta: number, events: WeaponMechanicEvent[]) {
    this.reloadRemainingSeconds = Math.max(0, this.reloadRemainingSeconds - delta);

    if (this.reloadRemainingSeconds > 0) {
      return;
    }

    const missingRounds = this.config.ammunition.magazineCapacity - this.magazineRounds;
    const loadedRounds = Math.min(missingRounds, this.reserveRounds);

    this.magazineRounds += loadedRounds;
    this.reserveRounds -= loadedRounds;
    this.isReloading = false;
    this.dryFireNotifiedThisPull = false;
    events.push({
      ...this.createEventBase(),
      loadedRounds,
      type: 'weapon:reload-completed',
    });
  }

  private getRoundInterval(modeConfig: Required<WeaponFireModeConfig>) {
    const baseInterval = 60 / modeConfig.roundsPerMinute;
    const varianceRatio = usesHeldTriggerSpacing(modeConfig.mode)
      ? modeConfig.fireIntervalVarianceRatio || this.config.timingVariance.fireIntervalRatio
      : 0;
    const variance = baseInterval * varianceRatio;

    return Math.max(0, baseInterval + randomCentered(variance));
  }

  private getReloadDuration() {
    return Math.max(
      MIN_RELOAD_SECONDS,
      this.config.ammunition.reloadTimeSeconds + randomCentered(this.config.timingVariance.reloadTimeSeconds),
    );
  }

  private createTriggerEvent(type: WeaponTriggerEvent['type']): WeaponTriggerEvent {
    return {
      ...this.createEventBase(),
      type,
    };
  }

  private createDryFireEvent(): WeaponDryFireEvent {
    return {
      ...this.createEventBase(),
      type: 'weapon:dry-fire',
    };
  }

  private createSafetyEvent(): WeaponSafetyEvent {
    return {
      ...this.createEventBase(),
      type: 'weapon:safety-engaged',
    };
  }

  private createEventBase(): WeaponEventBase {
    return {
      fireSelectorMode: this.fireSelectorMode,
      fireSelectorName: FIRE_SELECTOR_LABELS[this.fireSelectorMode],
      magazineRounds: this.magazineRounds,
      reserveRounds: this.reserveRounds,
      shotSequence: this.shotSequence,
      weaponName: this.config.displayName,
    };
  }
}

function normalizeConfig(config: WeaponMechanicsConfig): NormalizedWeaponMechanicsConfig {
  const ammunition = normalizeAmmunition(config.ammunition);
  const fireModes = new Map<FireSelectorMode, Required<WeaponFireModeConfig>>();
  const supportedFireModes: FireSelectorMode[] = [];

  for (const fireMode of config.supportedFireModes) {
    const normalizedMode = normalizeFireMode(fireMode);
    fireModes.set(normalizedMode.mode, normalizedMode);
    supportedFireModes.push(normalizedMode.mode);
  }

  if (fireModes.size === 0) {
    throw new Error(`Weapon mechanics for ${config.displayName} must define at least one fire mode.`);
  }

  if (!fireModes.has(config.defaultFireMode)) {
    throw new Error(`Default fire mode ${config.defaultFireMode} is not supported by ${config.displayName}.`);
  }

  return {
    ammunition,
    defaultFireMode: config.defaultFireMode,
    displayName: config.displayName,
    fireModes,
    supportedFireModes,
    timingVariance: {
      fireIntervalRatio: nonNegativeOrDefault(config.timingVariance?.fireIntervalRatio, DEFAULT_FIRE_INTERVAL_VARIANCE_RATIO),
      reloadTimeSeconds: nonNegativeOrDefault(config.timingVariance?.reloadTimeSeconds, DEFAULT_RELOAD_VARIANCE_SECONDS),
    },
  };
}

function normalizeAmmunition(config: WeaponAmmunitionConfig): Required<WeaponAmmunitionConfig> {
  const magazineCapacity = positiveIntegerOrDefault(config.magazineCapacity, 1);
  const reserveRounds = nonNegativeIntegerOrDefault(config.reserveRounds, 0);
  const startingMagazineRounds = clampInteger(
    config.startingMagazineRounds ?? magazineCapacity,
    0,
    magazineCapacity,
  );
  const startingReserveRounds = clampInteger(
    config.startingReserveRounds ?? reserveRounds,
    0,
    reserveRounds,
  );

  return {
    autoReloadOnEmpty: config.autoReloadOnEmpty ?? true,
    magazineCapacity,
    reloadTimeSeconds: Math.max(finiteOrDefault(config.reloadTimeSeconds, 1), MIN_RELOAD_SECONDS),
    reserveRounds,
    startingMagazineRounds,
    startingReserveRounds,
  };
}

function normalizeFireMode(config: WeaponFireModeConfig): Required<WeaponFireModeConfig> {
  return {
    burstCount: positiveIntegerOrDefault(config.burstCount, config.mode === 'burstFire' ? 3 : 1),
    completeBurstAfterTriggerRelease: config.completeBurstAfterTriggerRelease ?? config.mode === 'burstFire',
    fireIntervalVarianceRatio: nonNegativeOrDefault(config.fireIntervalVarianceRatio, 0),
    mode: config.mode,
    roundsPerMinute: Math.max(finiteOrDefault(config.roundsPerMinute, MIN_ROUNDS_PER_MINUTE), MIN_ROUNDS_PER_MINUTE),
  };
}

function usesHeldTriggerSpacing(mode: FireSelectorMode) {
  return mode === 'fullyAutomatic';
}

function clampInteger(value: number, min: number, max: number) {
  return Math.min(Math.max(Math.trunc(value), min), max);
}

function finiteOrDefault(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegativeIntegerOrDefault(value: number | undefined, fallback: number) {
  return Math.max(Math.trunc(finiteOrDefault(value, fallback)), 0);
}

function positiveIntegerOrDefault(value: number | undefined, fallback: number) {
  return Math.max(nonNegativeIntegerOrDefault(value, fallback), 1);
}

function nonNegativeOrDefault(value: number | undefined, fallback: number) {
  return Math.max(finiteOrDefault(value, fallback), 0);
}

function positiveModulo(value: number, divisor: number) {
  return ((value % divisor) + divisor) % divisor;
}

function randomCentered(range: number) {
  return (Math.random() * 2 - 1) * range;
}
