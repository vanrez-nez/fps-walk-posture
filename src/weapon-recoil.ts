import * as THREE from 'three';

const DEFAULT_MAX_CAMERA_ROTATION_DEGREES: WeaponRecoilRotationLimitConfig = {
  pitch: 8,
  roll: 4,
  yaw: 4,
};
const DEFAULT_MAX_WEAPON_POSITION = new THREE.Vector3(0.08, 0.08, 0.16);
const DEFAULT_MAX_WEAPON_ROTATION_DEGREES: WeaponRecoilRotationLimitConfig = {
  pitch: 14,
  roll: 10,
  yaw: 8,
};
const DEFAULT_RETURN_SECONDS = 0.12;
const MIN_RETURN_SECONDS = 0.001;
const RECOIL_EPSILON = 0.00001;

export type WeaponRecoilRotationConfig = {
  pitchDegrees?: number;
  pitchVarianceDegrees?: number;
  rollDegrees?: number;
  rollVarianceDegrees?: number;
  yawDegrees?: number;
  yawVarianceDegrees?: number;
};

export type WeaponRecoilRotationLimitConfig = {
  pitch?: number;
  roll?: number;
  yaw?: number;
};

export type WeaponRecoilPositionConfig = {
  offset: THREE.Vector3;
  variance?: THREE.Vector3;
};

export type WeaponRecoilConfig = {
  cameraRotation?: WeaponRecoilRotationConfig;
  enabled?: boolean;
  maxCameraRotationDegrees?: WeaponRecoilRotationLimitConfig;
  maxWeaponPosition?: THREE.Vector3;
  maxWeaponRotationDegrees?: WeaponRecoilRotationLimitConfig;
  returnSeconds?: number;
  weaponPosition?: WeaponRecoilPositionConfig;
  weaponRotation?: WeaponRecoilRotationConfig;
};

export type WeaponRecoilFrame = {
  active: boolean;
  cameraRotation: THREE.Euler;
  progress: number;
  weaponOffset: THREE.Vector3;
  weaponRotation: THREE.Euler;
};

export class WeaponRecoilController {
  private readonly cameraRotation = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly frame: WeaponRecoilFrame = createWeaponRecoilFrame();
  private readonly weaponOffset = new THREE.Vector3();
  private readonly weaponRotation = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(private config: WeaponRecoilConfig | undefined = undefined) {}

  fire(config = this.config) {
    if (config === undefined || config.enabled === false) {
      return;
    }

    addRotationImpulse(this.cameraRotation, config.cameraRotation);
    addPositionImpulse(this.weaponOffset, config.weaponPosition);
    addRotationImpulse(this.weaponRotation, config.weaponRotation);
    clampEulerDegrees(this.cameraRotation, config.maxCameraRotationDegrees, DEFAULT_MAX_CAMERA_ROTATION_DEGREES);
    clampVectorAbs(this.weaponOffset, config.maxWeaponPosition ?? DEFAULT_MAX_WEAPON_POSITION);
    clampEulerDegrees(this.weaponRotation, config.maxWeaponRotationDegrees, DEFAULT_MAX_WEAPON_ROTATION_DEGREES);
    this.writeFrame();
  }

  getFrame(): WeaponRecoilFrame {
    return this.frame;
  }

  reset() {
    this.cameraRotation.set(0, 0, 0, 'YXZ');
    this.weaponOffset.set(0, 0, 0);
    this.weaponRotation.set(0, 0, 0, 'YXZ');
    this.writeFrame();
  }

  setConfig(config: WeaponRecoilConfig | undefined) {
    this.config = config;
  }

  update(delta: number): WeaponRecoilFrame {
    const returnSeconds = Math.max(this.config?.returnSeconds ?? DEFAULT_RETURN_SECONDS, MIN_RETURN_SECONDS);
    const decay = Math.exp(-Math.max(delta, 0) / returnSeconds);

    this.cameraRotation.set(
      dampToZero(this.cameraRotation.x, decay),
      dampToZero(this.cameraRotation.y, decay),
      dampToZero(this.cameraRotation.z, decay),
      'YXZ',
    );
    this.weaponOffset.set(
      dampToZero(this.weaponOffset.x, decay),
      dampToZero(this.weaponOffset.y, decay),
      dampToZero(this.weaponOffset.z, decay),
    );
    this.weaponRotation.set(
      dampToZero(this.weaponRotation.x, decay),
      dampToZero(this.weaponRotation.y, decay),
      dampToZero(this.weaponRotation.z, decay),
      'YXZ',
    );
    this.writeFrame();

    return this.frame;
  }

  private writeFrame() {
    this.frame.cameraRotation.copy(this.cameraRotation);
    this.frame.weaponOffset.copy(this.weaponOffset);
    this.frame.weaponRotation.copy(this.weaponRotation);
    this.frame.progress = THREE.MathUtils.clamp(getRecoilMagnitude(this.frame), 0, 1);
    this.frame.active = this.frame.progress > 0;
  }
}

export function createWeaponRecoilFrame(): WeaponRecoilFrame {
  return {
    active: false,
    cameraRotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    progress: 0,
    weaponOffset: new THREE.Vector3(),
    weaponRotation: new THREE.Euler(0, 0, 0, 'YXZ'),
  };
}

function addRotationImpulse(target: THREE.Euler, config: WeaponRecoilRotationConfig | undefined) {
  if (config === undefined) {
    return;
  }

  target.set(
    target.x + degreesWithVariance(config.pitchDegrees, config.pitchVarianceDegrees),
    target.y + degreesWithVariance(config.yawDegrees, config.yawVarianceDegrees),
    target.z + degreesWithVariance(config.rollDegrees, config.rollVarianceDegrees),
    'YXZ',
  );
}

function addPositionImpulse(target: THREE.Vector3, config: WeaponRecoilPositionConfig | undefined) {
  if (config === undefined) {
    return;
  }

  const variance = config.variance;

  target.x += config.offset.x + randomCentered(variance?.x ?? 0);
  target.y += config.offset.y + randomCentered(variance?.y ?? 0);
  target.z += config.offset.z + randomCentered(variance?.z ?? 0);
}

function clampEulerDegrees(
  target: THREE.Euler,
  config: WeaponRecoilRotationLimitConfig | undefined,
  fallback: WeaponRecoilRotationLimitConfig,
) {
  target.set(
    clampAbs(target.x, THREE.MathUtils.degToRad(nonNegativeOrFallback(config?.pitch, fallback.pitch ?? 0))),
    clampAbs(target.y, THREE.MathUtils.degToRad(nonNegativeOrFallback(config?.yaw, fallback.yaw ?? 0))),
    clampAbs(target.z, THREE.MathUtils.degToRad(nonNegativeOrFallback(config?.roll, fallback.roll ?? 0))),
    'YXZ',
  );
}

function clampVectorAbs(target: THREE.Vector3, max: THREE.Vector3) {
  target.x = clampAbs(target.x, Math.max(max.x, 0));
  target.y = clampAbs(target.y, Math.max(max.y, 0));
  target.z = clampAbs(target.z, Math.max(max.z, 0));
}

function clampAbs(value: number, max: number) {
  return THREE.MathUtils.clamp(value, -max, max);
}

function dampToZero(value: number, decay: number) {
  const damped = value * decay;

  return Math.abs(damped) <= RECOIL_EPSILON ? 0 : damped;
}

function degreesWithVariance(value = 0, variance = 0) {
  return THREE.MathUtils.degToRad(value + randomCentered(variance));
}

function getRecoilMagnitude(frame: WeaponRecoilFrame) {
  return Math.max(
    Math.abs(frame.cameraRotation.x),
    Math.abs(frame.cameraRotation.y),
    Math.abs(frame.cameraRotation.z),
    frame.weaponOffset.length(),
    Math.abs(frame.weaponRotation.x),
    Math.abs(frame.weaponRotation.y),
    Math.abs(frame.weaponRotation.z),
  );
}

function nonNegativeOrFallback(value: number | undefined, fallback: number) {
  return Math.max(typeof value === 'number' && Number.isFinite(value) ? value : fallback, 0);
}

function randomCentered(maxOffset: number) {
  return (Math.random() * 2 - 1) * Math.max(maxOffset, 0);
}
