import * as THREE from 'three';
import type { PlayerFrameState } from './player-physics';
import type { WeaponMechanicEvent } from './weapon-mechanics';

const DEFAULT_GLOBAL_POOL_SIZE = 8;
const DEFAULT_POSITIONAL_POOL_SIZE = 12;
const DEFAULT_STEP_HEIGHT_OFFSET = 1.55;
const DEFAULT_STEP_MIN_INTERVAL_SECONDS = 0.08;
const DEFAULT_STEP_PHASES = [Math.PI * 0.5, Math.PI * 1.5] as const;
const DEFAULT_STEP_SOUND_URLS = [
  '/assets/audio/steps/step-1.ogg',
  '/assets/audio/steps/step-2.ogg',
  '/assets/audio/steps/step-3.ogg',
  '/assets/audio/steps/step-4.ogg',
  '/assets/audio/steps/step-5.ogg',
] as const;
const DEFAULT_WEAPON_SOUND_URLS = {
  fire: '/assets/audio/weapons/sample-fire.ogg',
  reload: '/assets/audio/weapons/reload.ogg',
} as const;
const MIN_ACTIVE_BOB_FADE = 0.05;
const MIN_ACTIVE_STEP_SPEED = 0.2;
const TAU = Math.PI * 2;

export type SoundManagerOptions = {
  globalPoolSize?: number;
  listenerParent: THREE.Object3D;
  masterVolume?: number;
  positionalPoolSize?: number;
  steps?: Partial<StepSoundOptions>;
  weapons?: Partial<WeaponSoundOptions>;
};

export type StepSoundOptions = {
  detuneJitterCents: number;
  enabled: boolean;
  maxDistance: number;
  minIntervalSeconds: number;
  playbackRateJitter: number;
  positional: boolean;
  refDistance: number;
  rolloffFactor: number;
  sourceHeightOffset: number;
  urls: readonly string[];
  volume: number;
};

export type FootstepSyncOptions = {
  bobFrequencyScale?: number;
};

export type WeaponSoundOptions = {
  detuneJitterCents: number;
  enabled: boolean;
  firePlaybackRateJitter: number;
  fireUrl: string;
  fireVolume: number;
  reloadUrl: string;
  reloadVolume: number;
};

export type OneShotSoundOptions = {
  buffer: AudioBuffer;
  detune?: number;
  distanceModel?: DistanceModelType;
  maxDistance?: number;
  playbackRate?: number;
  position?: THREE.Vector3;
  positional?: boolean;
  refDistance?: number;
  rolloffFactor?: number;
  volume?: number;
};

export class SoundManager {
  readonly listener = new THREE.AudioListener();
  readonly object = new THREE.Group();

  private readonly audioLoader = new THREE.AudioLoader();
  private readonly globalPool: THREE.Audio[] = [];
  private readonly globalPoolSize: number;
  private readonly listenerParent: THREE.Object3D;
  private readonly positionalPool: THREE.PositionalAudio[] = [];
  private readonly positionalPoolSize: number;
  private readonly stepOptions: StepSoundOptions;
  private readonly stepPosition = new THREE.Vector3();
  private readonly weaponOptions: WeaponSoundOptions;

  private globalPoolCursor = 0;
  private hasPreviousStepPhase = false;
  private positionalPoolCursor = 0;
  private previousStepPhase = 0;
  private scaledStepPhase = 0;
  private stepBuffers: AudioBuffer[] = [];
  private lastStepBufferIndex = -1;
  private lastStepTime = Number.NEGATIVE_INFINITY;
  private weaponFireBuffer: AudioBuffer | null = null;
  private weaponReloadBuffer: AudioBuffer | null = null;

  constructor({
    globalPoolSize = DEFAULT_GLOBAL_POOL_SIZE,
    listenerParent,
    masterVolume = 1,
    positionalPoolSize = DEFAULT_POSITIONAL_POOL_SIZE,
    steps,
    weapons,
  }: SoundManagerOptions) {
    this.globalPoolSize = Math.max(1, Math.trunc(globalPoolSize));
    this.listenerParent = listenerParent;
    this.positionalPoolSize = Math.max(1, Math.trunc(positionalPoolSize));
    this.stepOptions = createStepOptions(steps);
    this.weaponOptions = createWeaponOptions(weapons);

    this.object.name = 'sound-manager';
    this.listener.name = 'audio-listener';
    this.listener.setMasterVolume(masterVolume);
    this.listenerParent.add(this.listener);

    this.bindUnlockEvents();
  }

  async loadSteps() {
    this.stepBuffers = await Promise.all(this.stepOptions.urls.map((url) => this.audioLoader.loadAsync(url)));
  }

  async loadWeaponEffects() {
    [this.weaponFireBuffer, this.weaponReloadBuffer] = await Promise.all([
      this.audioLoader.loadAsync(this.weaponOptions.fireUrl),
      this.audioLoader.loadAsync(this.weaponOptions.reloadUrl),
    ]);
  }

  playWeaponMechanicEvent(event: WeaponMechanicEvent) {
    if (!this.weaponOptions.enabled) {
      return;
    }

    if (event.type === 'weapon:round-fired') {
      this.playWeaponFire();
    } else if (event.type === 'weapon:reload-started') {
      this.playWeaponReload();
    }
  }

  updateFootsteps(playerFrame: PlayerFrameState, options: FootstepSyncOptions = {}) {
    if (!this.stepOptions.enabled || this.stepBuffers.length === 0) {
      this.resetStepSync(playerFrame.bobPhase);
      return;
    }

    if (!playerFrame.grounded || playerFrame.bobFade < MIN_ACTIVE_BOB_FADE || playerFrame.horizontalSpeed < MIN_ACTIVE_STEP_SPEED) {
      this.resetStepSync(playerFrame.bobPhase);
      return;
    }

    if (!this.hasPreviousStepPhase) {
      this.hasPreviousStepPhase = true;
      this.previousStepPhase = playerFrame.bobPhase;
      this.scaledStepPhase = 0;
      return;
    }

    const phaseDelta = wrappedPhaseDelta(this.previousStepPhase, playerFrame.bobPhase);
    const previousScaledPhase = this.scaledStepPhase;

    this.scaledStepPhase = wrapPhase(this.scaledStepPhase + phaseDelta * (options.bobFrequencyScale ?? 1));
    this.previousStepPhase = playerFrame.bobPhase;

    for (const stepPhase of DEFAULT_STEP_PHASES) {
      if (crossedPhase(previousScaledPhase, this.scaledStepPhase, stepPhase)) {
        this.playStep(playerFrame);
      }
    }
  }

  playOneShot({
    buffer,
    detune = 0,
    distanceModel = 'inverse',
    maxDistance = 30,
    playbackRate = 1,
    position,
    positional = false,
    refDistance = 1,
    rolloffFactor = 1,
    volume = 1,
  }: OneShotSoundOptions) {
    if (this.listener.context.state === 'closed') {
      return;
    }

    const sound = positional
      ? this.getPositionalSource({ distanceModel, maxDistance, position, refDistance, rolloffFactor })
      : this.getGlobalSource();

    this.stopSource(sound);
    sound.setBuffer(buffer);
    sound.setVolume(volume);
    sound.setDetune(detune);
    sound.setPlaybackRate(playbackRate);
    sound.setLoop(false);
    sound.play();
  }

  dispose() {
    this.unbindUnlockEvents();

    for (const sound of this.globalPool) {
      this.stopSource(sound);
      sound.removeFromParent();
    }

    for (const sound of this.positionalPool) {
      this.stopSource(sound);
      sound.removeFromParent();
    }

    this.listener.removeFromParent();
    this.object.removeFromParent();
  }

  private playStep(playerFrame: PlayerFrameState) {
    const now = this.listener.context.currentTime;

    if (now - this.lastStepTime < this.stepOptions.minIntervalSeconds) {
      return;
    }

    const buffer = this.pickStepBuffer();
    this.lastStepTime = now;

    this.stepPosition.copy(playerFrame.position);
    this.stepPosition.y -= this.stepOptions.sourceHeightOffset;

    this.playOneShot({
      buffer,
      detune: randomCentered(this.stepOptions.detuneJitterCents),
      maxDistance: this.stepOptions.maxDistance,
      playbackRate: 1 + randomCentered(this.stepOptions.playbackRateJitter),
      position: this.stepPosition,
      positional: this.stepOptions.positional,
      refDistance: this.stepOptions.refDistance,
      rolloffFactor: this.stepOptions.rolloffFactor,
      volume: this.stepOptions.volume,
    });
  }

  private playWeaponFire() {
    if (this.weaponFireBuffer === null) {
      return;
    }

    this.playOneShot({
      buffer: this.weaponFireBuffer,
      detune: randomCentered(this.weaponOptions.detuneJitterCents),
      playbackRate: 1 + randomCentered(this.weaponOptions.firePlaybackRateJitter),
      volume: this.weaponOptions.fireVolume,
    });
  }

  private playWeaponReload() {
    if (this.weaponReloadBuffer === null) {
      return;
    }

    this.playOneShot({
      buffer: this.weaponReloadBuffer,
      volume: this.weaponOptions.reloadVolume,
    });
  }

  private pickStepBuffer() {
    if (this.stepBuffers.length === 1) {
      this.lastStepBufferIndex = 0;
      return this.stepBuffers[0];
    }

    let index = Math.floor(Math.random() * this.stepBuffers.length);

    if (index === this.lastStepBufferIndex) {
      index = (index + 1 + Math.floor(Math.random() * (this.stepBuffers.length - 1))) % this.stepBuffers.length;
    }

    this.lastStepBufferIndex = index;

    return this.stepBuffers[index];
  }

  private getGlobalSource() {
    const sound = findIdleSource(this.globalPool);

    if (sound !== null) {
      return sound;
    }

    if (this.globalPool.length < this.globalPoolSize) {
      const nextSound = new THREE.Audio(this.listener);
      this.globalPool.push(nextSound);
      this.object.add(nextSound);
      return nextSound;
    }

    const fallback = this.globalPool[this.globalPoolCursor];
    this.globalPoolCursor = (this.globalPoolCursor + 1) % this.globalPool.length;

    return fallback;
  }

  private getPositionalSource({
    distanceModel,
    maxDistance,
    position,
    refDistance,
    rolloffFactor,
  }: Required<Pick<OneShotSoundOptions, 'distanceModel' | 'maxDistance' | 'refDistance' | 'rolloffFactor'>> & {
    position?: THREE.Vector3;
  }) {
    const sound = findIdleSource(this.positionalPool) ?? this.createOrRecyclePositionalSource();

    sound.position.copy(position ?? this.object.position);
    sound.setDistanceModel(distanceModel);
    sound.setMaxDistance(maxDistance);
    sound.setRefDistance(refDistance);
    sound.setRolloffFactor(rolloffFactor);
    sound.updateMatrixWorld(true);

    return sound;
  }

  private createOrRecyclePositionalSource() {
    if (this.positionalPool.length < this.positionalPoolSize) {
      const nextSound = new THREE.PositionalAudio(this.listener);
      this.positionalPool.push(nextSound);
      this.object.add(nextSound);
      return nextSound;
    }

    const fallback = this.positionalPool[this.positionalPoolCursor];
    this.positionalPoolCursor = (this.positionalPoolCursor + 1) % this.positionalPool.length;

    return fallback;
  }

  private resetStepSync(bobPhase: number) {
    this.hasPreviousStepPhase = false;
    this.previousStepPhase = bobPhase;
    this.scaledStepPhase = 0;
  }

  private stopSource(sound: THREE.Audio | THREE.PositionalAudio) {
    if (!sound.isPlaying) {
      return;
    }

    sound.stop();
    sound.disconnect();
  }

  private resumeAudio = () => {
    if (this.listener.context.state === 'suspended') {
      void this.listener.context.resume();
    }
  };

  private bindUnlockEvents() {
    window.addEventListener('keydown', this.resumeAudio, { capture: true });
    window.addEventListener('pointerdown', this.resumeAudio, { capture: true });
    window.addEventListener('touchstart', this.resumeAudio, { capture: true });
  }

  private unbindUnlockEvents() {
    window.removeEventListener('keydown', this.resumeAudio, { capture: true });
    window.removeEventListener('pointerdown', this.resumeAudio, { capture: true });
    window.removeEventListener('touchstart', this.resumeAudio, { capture: true });
  }
}

function createStepOptions(options: Partial<StepSoundOptions> = {}): StepSoundOptions {
  return {
    detuneJitterCents: nonNegativeOrDefault(options.detuneJitterCents, 45),
    enabled: options.enabled ?? true,
    maxDistance: positiveOrDefault(options.maxDistance, 9),
    minIntervalSeconds: positiveOrDefault(options.minIntervalSeconds, DEFAULT_STEP_MIN_INTERVAL_SECONDS),
    playbackRateJitter: nonNegativeOrDefault(options.playbackRateJitter, 0.045),
    positional: options.positional ?? true,
    refDistance: positiveOrDefault(options.refDistance, 0.8),
    rolloffFactor: nonNegativeOrDefault(options.rolloffFactor, 1.2),
    sourceHeightOffset: nonNegativeOrDefault(options.sourceHeightOffset, DEFAULT_STEP_HEIGHT_OFFSET),
    urls: options.urls ?? DEFAULT_STEP_SOUND_URLS,
    volume: THREE.MathUtils.clamp(finiteOrDefault(options.volume, 0.55), 0, 1),
  };
}

function createWeaponOptions(options: Partial<WeaponSoundOptions> = {}): WeaponSoundOptions {
  return {
    detuneJitterCents: nonNegativeOrDefault(options.detuneJitterCents, 18),
    enabled: options.enabled ?? true,
    firePlaybackRateJitter: nonNegativeOrDefault(options.firePlaybackRateJitter, 0.025),
    fireUrl: options.fireUrl ?? DEFAULT_WEAPON_SOUND_URLS.fire,
    fireVolume: THREE.MathUtils.clamp(finiteOrDefault(options.fireVolume, 0.75), 0, 1),
    reloadUrl: options.reloadUrl ?? DEFAULT_WEAPON_SOUND_URLS.reload,
    reloadVolume: THREE.MathUtils.clamp(finiteOrDefault(options.reloadVolume, 0.7), 0, 1),
  };
}

function findIdleSource<TSource extends THREE.Audio | THREE.PositionalAudio>(pool: TSource[]) {
  return pool.find((source) => !source.isPlaying) ?? null;
}

function crossedPhase(previous: number, current: number, target: number) {
  const travel = positivePhaseDelta(previous, current);

  if (travel <= 0) {
    return false;
  }

  const distanceToTarget = positivePhaseDelta(previous, target);

  return distanceToTarget > 0 && distanceToTarget <= travel;
}

function positivePhaseDelta(from: number, to: number) {
  return wrapPhase(to - from);
}

function wrappedPhaseDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function wrapPhase(value: number) {
  return ((value % TAU) + TAU) % TAU;
}

function randomCentered(range: number) {
  return (Math.random() * 2 - 1) * range;
}

function finiteOrDefault(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegativeOrDefault(value: number | undefined, fallback: number) {
  return Math.max(finiteOrDefault(value, fallback), 0);
}

function positiveOrDefault(value: number | undefined, fallback: number) {
  return Math.max(finiteOrDefault(value, fallback), Number.EPSILON);
}
