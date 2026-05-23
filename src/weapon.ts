import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ViewFrameState } from './fps-camera';
import type { WeaponCycleOffset } from './weapon-cycle';

const DEFAULT_BASE_OFFSET = new THREE.Vector3(0.08, -0.12, -0.13);
const DEFAULT_BASE_ROTATION = new THREE.Euler(0, Math.PI, 0, 'YXZ');
const DEFAULT_TARGET_SIZE = 0.48;
const IDLE_BREATH_BASE_RATE = 0.42;
const IDLE_BREATH_FADE_IN_RATE = 2.8;
const IDLE_BREATH_FADE_OUT_RATE = 9;
const IDLE_BREATH_POSITION_X = 0.0015;
const IDLE_BREATH_POSITION_Y = 0.006;
const IDLE_BREATH_POSITION_Z = 0.0035;
const IDLE_BREATH_ROTATION_PITCH = THREE.MathUtils.degToRad(0.22);
const IDLE_BREATH_ROTATION_ROLL = THREE.MathUtils.degToRad(0.12);
const IDLE_BREATH_ROTATION_YAW = THREE.MathUtils.degToRad(0.08);
const IDLE_BREATH_SPEED_REFERENCE = 1.4;
const MAX_MOVEMENT_LAG_EVENTS = 16;
const MAX_TURN_RESPONSE_FRAMES = 64;
const MIN_MOVEMENT_LAG_DURATION = 0.001;
const MIN_SPEED_REFERENCE = 0.01;
const MIN_TURN_RESPONSE_FRAMES = 1;

const DEFAULT_PRESENTATION_TUNING: WeaponPresentationTuning = {
  bobLateralScale: 0.035,
  bobVerticalScale: 0.01,
  idleBreathIntensity: 1,
  idleBreathScale: 1,
  landingDropScale: 0.015,
  movementLagDuration: 0.4,
  movementLagMax: 0.025,
  movementLagScale: 0.025,
  speedReference: 20,
  turnLagAverageFrames: 10,
  turnLagMaxDegrees: 10,
  turnLagScale: 0.25,
};

export type WeaponPresentationTuning = {
  bobLateralScale: number;
  bobVerticalScale: number;
  idleBreathIntensity: number;
  idleBreathScale: number;
  landingDropScale: number;
  movementLagDuration: number;
  movementLagMax: number;
  movementLagScale: number;
  speedReference: number;
  turnLagAverageFrames: number;
  turnLagMaxDegrees: number;
  turnLagScale: number;
};

type MovementLagEvent = {
  time: number;
  x: number;
  y: number;
  z: number;
};

export type WeaponDebugState = {
  localOffset: THREE.Vector3;
  movementLag: THREE.Vector3;
  objectPosition: THREE.Vector3;
  objectQuaternion: THREE.Quaternion;
  presentationTime: number;
  rawTurnLagEuler: THREE.Euler;
  turnLagLimitDegrees: number;
  turnLagEuler: THREE.Euler;
  turnLagQuaternion: THREE.Quaternion;
};

export type WeaponOptions = {
  targetSize?: number;
  url: string;
  baseOffset?: THREE.Vector3;
  baseRotation?: THREE.Euler;
  baseScale?: number;
  presentationTuning?: Partial<WeaponPresentationTuning>;
};

export type WeaponPresentationFrame = {
  view: ViewFrameState;
  playerVelocity: THREE.Vector3;
  grounded: boolean;
  bobPhase: number;
  bobFade: number;
  bobSin: number;
  moveX: number;
  moveZ: number;
  jumped: boolean;
  landingImpulse: number;
  recoil: {
    active: boolean;
    progress: number;
  };
};

export class Weapon {
  readonly object = new THREE.Group();

  private readonly baseOffset: THREE.Vector3;
  private readonly baseRotation: THREE.Euler;
  private readonly cameraForward = new THREE.Vector3();
  private readonly cameraRight = new THREE.Vector3();
  private readonly cameraUp = new THREE.Vector3();
  private readonly cycleQuaternion = new THREE.Quaternion();
  private readonly idleBreathEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly idleBreathOffset = new THREE.Vector3();
  private readonly idleBreathRotation = new THREE.Quaternion();
  private readonly loader = new GLTFLoader();
  private readonly localOffset = new THREE.Vector3();
  private readonly localRotation = new THREE.Quaternion();
  private readonly modelRotation = new THREE.Quaternion();
  private readonly movementLag = new THREE.Vector3();
  private readonly movementLagEvents = createMovementLagEvents();
  private readonly debugRawTurnLagEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly debugTurnLagEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly targetSize: number;
  private readonly turnLagEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly turnLagRotation = new THREE.Quaternion();
  private readonly url: string;
  private baseScale: number;
  private hasPreviousViewAngles = false;
  private movementLagEventCount = 0;
  private nextMovementLagEvent = 0;
  private presentationTuning: WeaponPresentationTuning;
  private presentationTime = 0;
  private idleBreathWeight = 0;
  private previousMoveX = 0;
  private previousMoveZ = 0;
  private previousViewPitch = 0;
  private previousViewYaw = 0;
  private turnLagPitch = 0;
  private turnLagYaw = 0;

  constructor(options: WeaponOptions) {
    this.object.name = 'weapon';
    this.baseOffset = options.baseOffset?.clone() ?? DEFAULT_BASE_OFFSET.clone();
    this.baseRotation = options.baseRotation?.clone() ?? DEFAULT_BASE_ROTATION.clone();
    this.baseScale = options.baseScale ?? 1;
    this.presentationTuning = createPresentationTuning(options.presentationTuning);
    this.targetSize = options.targetSize ?? DEFAULT_TARGET_SIZE;
    this.url = options.url;
    this.modelRotation.setFromEuler(this.baseRotation);
    this.object.scale.setScalar(this.baseScale);
  }

  async load() {
    const gltf = await this.loader.loadAsync(this.url);
    const model = gltf.scene;

    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    this.normalizeViewModel(model);
    this.object.clear();
    this.object.add(model);
  }

  getCenter(target = new THREE.Vector3()) {
    return new THREE.Box3().setFromObject(this.object).getCenter(target);
  }

  getBaseOffset(target = new THREE.Vector3()) {
    return target.copy(this.baseOffset);
  }

  getBaseRotation(target = new THREE.Euler(0, 0, 0, 'YXZ')) {
    return target.copy(this.baseRotation);
  }

  getBaseScale() {
    return this.baseScale;
  }

  getPresentationTuning(): WeaponPresentationTuning {
    return { ...this.presentationTuning };
  }

  getDebugState(): WeaponDebugState {
    this.debugTurnLagEuler.setFromQuaternion(this.turnLagRotation, 'YXZ');

    return {
      localOffset: this.localOffset.clone(),
      movementLag: this.movementLag.clone(),
      objectPosition: this.object.position.clone(),
      objectQuaternion: this.object.quaternion.clone(),
      presentationTime: this.presentationTime,
      rawTurnLagEuler: this.debugRawTurnLagEuler.clone(),
      turnLagLimitDegrees: this.presentationTuning.turnLagMaxDegrees,
      turnLagEuler: this.debugTurnLagEuler.clone(),
      turnLagQuaternion: this.turnLagRotation.clone(),
    };
  }

  setBaseOffset(offset: THREE.Vector3) {
    this.baseOffset.copy(offset);
  }

  setBaseRotation(rotation: THREE.Euler) {
    this.baseRotation.copy(rotation);
    this.modelRotation.setFromEuler(this.baseRotation);
  }

  setBaseScale(scale: number) {
    this.baseScale = Math.max(scale, 0.01);
    this.object.scale.setScalar(this.baseScale);
  }

  setPresentationTuning(tuning: Partial<WeaponPresentationTuning>) {
    this.presentationTuning = createPresentationTuning({
      ...this.presentationTuning,
      ...tuning,
    });
  }

  update(delta: number, frame: WeaponPresentationFrame, cycleOffset: WeaponCycleOffset) {
    this.presentationTime += Math.max(delta, 0);
    this.updateCameraAxes(frame.view.quaternion);
    this.updateLocalOffset(delta, frame);
    this.updateTurnLag(delta, frame.view);

    this.object.position.copy(frame.view.origin);
    this.object.position.addScaledVector(this.cameraRight, this.localOffset.x);
    this.object.position.addScaledVector(this.cameraUp, this.localOffset.y);
    this.object.position.addScaledVector(this.cameraForward, -this.localOffset.z);
    this.object.position.addScaledVector(this.cameraRight, cycleOffset.position.x);
    this.object.position.addScaledVector(this.cameraUp, cycleOffset.position.y);
    this.object.position.addScaledVector(this.cameraForward, -cycleOffset.position.z);

    this.cycleQuaternion.setFromEuler(cycleOffset.rotation);
    this.localRotation
      .copy(frame.view.quaternion)
      .multiply(this.turnLagRotation)
      .multiply(this.idleBreathRotation)
      .multiply(this.modelRotation)
      .multiply(this.cycleQuaternion);

    this.object.quaternion.copy(this.localRotation);
    this.object.visible = cycleOffset.visible;
  }

  private normalizeViewModel(model: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxAxis = Math.max(size.x, size.y, size.z);
    const scale = maxAxis > 0 ? this.targetSize / maxAxis : 1;

    model.scale.multiplyScalar(scale);
    model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  }

  private updateCameraAxes(viewQuaternion: THREE.Quaternion) {
    this.cameraRight.set(1, 0, 0).applyQuaternion(viewQuaternion);
    this.cameraUp.set(0, 1, 0).applyQuaternion(viewQuaternion);
    this.cameraForward.set(0, 0, -1).applyQuaternion(viewQuaternion);
  }

  private updateLocalOffset(delta: number, frame: WeaponPresentationFrame) {
    const tuning = this.presentationTuning;
    const horizontalSpeed = Math.hypot(frame.playerVelocity.x, frame.playerVelocity.z);
    const speedFraction = THREE.MathUtils.clamp(horizontalSpeed / tuning.speedReference, 0, 1);
    const bobX = Math.sin(frame.bobPhase) * frame.bobFade * tuning.bobLateralScale * speedFraction;
    const bobY = frame.bobSin * tuning.bobVerticalScale * speedFraction;

    this.updateMovementLag(frame);
    this.updateIdleBreath(delta, frame, horizontalSpeed);

    this.localOffset.copy(this.baseOffset);
    this.localOffset.x += bobX + this.movementLag.x + this.idleBreathOffset.x;
    this.localOffset.y += bobY + this.movementLag.y + this.idleBreathOffset.y - frame.landingImpulse * tuning.landingDropScale;
    this.localOffset.z += this.movementLag.z + this.idleBreathOffset.z;
  }

  private updateIdleBreath(delta: number, frame: WeaponPresentationFrame, horizontalSpeed: number) {
    const tuning = this.presentationTuning;
    const movementActivity = THREE.MathUtils.clamp(horizontalSpeed / IDLE_BREATH_SPEED_REFERENCE, 0, 1);
    const landingActivity = THREE.MathUtils.clamp(frame.landingImpulse, 0, 1);
    const recoilActivity = frame.recoil.active ? 1 : 0;
    const airborneActivity = frame.grounded ? 0 : 1;
    const activity = Math.max(movementActivity, frame.bobFade, landingActivity, recoilActivity, airborneActivity);
    const targetWeight = THREE.MathUtils.clamp(1 - activity, 0, 1) * tuning.idleBreathIntensity;
    const rate = targetWeight > this.idleBreathWeight ? IDLE_BREATH_FADE_IN_RATE : IDLE_BREATH_FADE_OUT_RATE;
    const follow = 1 - Math.exp(-Math.max(delta, 0) * rate);

    this.idleBreathWeight += (targetWeight - this.idleBreathWeight) * follow;

    if (this.idleBreathWeight <= 0.0001 || tuning.idleBreathScale === 0) {
      this.idleBreathWeight = 0;
      this.idleBreathOffset.set(0, 0, 0);
      this.idleBreathRotation.identity();
      return;
    }

    const phase = this.presentationTime * Math.PI * 2 * IDLE_BREATH_BASE_RATE;
    const halfPhase = phase * 0.5;
    const breath = Math.sin(phase);
    const slowBreath = Math.sin(halfPhase + 0.65);
    const scale = this.idleBreathWeight * tuning.idleBreathScale;

    this.idleBreathOffset.set(
      slowBreath * IDLE_BREATH_POSITION_X * scale,
      breath * IDLE_BREATH_POSITION_Y * scale,
      (1 - Math.cos(phase)) * IDLE_BREATH_POSITION_Z * scale,
    );
    this.idleBreathEuler.set(
      breath * IDLE_BREATH_ROTATION_PITCH * scale,
      slowBreath * IDLE_BREATH_ROTATION_YAW * scale,
      -slowBreath * IDLE_BREATH_ROTATION_ROLL * scale,
      'YXZ',
    );
    this.idleBreathRotation.setFromEuler(this.idleBreathEuler);
  }

  private updateMovementLag(frame: WeaponPresentationFrame) {
    const tuning = this.presentationTuning;
    const moveX = sanitizeMoveAxis(frame.moveX);
    const moveZ = sanitizeMoveAxis(frame.moveZ);

    if (moveX !== this.previousMoveX) {
      this.addMovementLagEvent(moveX - this.previousMoveX, 0, 0);
      this.previousMoveX = moveX;
    }

    if (moveZ !== this.previousMoveZ) {
      this.addMovementLagEvent(0, 0, moveZ - this.previousMoveZ);
      this.previousMoveZ = moveZ;
    }

    if (frame.jumped) {
      this.addMovementLagEvent(0, 1, 0);
    }

    const duration = Math.max(tuning.movementLagDuration, MIN_MOVEMENT_LAG_DURATION);
    this.movementLag.set(0, 0, 0);

    for (let i = 0; i < this.movementLagEventCount; i++) {
      const index = (this.nextMovementLagEvent - 1 - i + MAX_MOVEMENT_LAG_EVENTS) % MAX_MOVEMENT_LAG_EVENTS;
      const event = this.movementLagEvents[index];
      const age = this.presentationTime - event.time;

      if (age >= duration) {
        break;
      }

      const progress = THREE.MathUtils.clamp(age / duration, 0, 1);
      const curve = (1 - Math.cos(progress * Math.PI * 2)) * 0.5;
      const scale = tuning.movementLagScale * curve;

      this.movementLag.x -= event.x * scale;
      this.movementLag.y -= event.y * scale * 0.5;
      this.movementLag.z += event.z * scale;
    }

    this.movementLag.x = THREE.MathUtils.clamp(this.movementLag.x, -tuning.movementLagMax, tuning.movementLagMax);
    this.movementLag.y = THREE.MathUtils.clamp(this.movementLag.y, -tuning.movementLagMax, tuning.movementLagMax);
    this.movementLag.z = THREE.MathUtils.clamp(this.movementLag.z, -tuning.movementLagMax, tuning.movementLagMax);
  }

  private addMovementLagEvent(x: number, y: number, z: number) {
    const event = this.movementLagEvents[this.nextMovementLagEvent];
    event.time = this.presentationTime;
    event.x = x;
    event.y = y;
    event.z = z;

    this.nextMovementLagEvent = (this.nextMovementLagEvent + 1) % MAX_MOVEMENT_LAG_EVENTS;
    this.movementLagEventCount = Math.min(this.movementLagEventCount + 1, MAX_MOVEMENT_LAG_EVENTS);
  }

  private updateTurnLag(delta: number, view: ViewFrameState) {
    const tuning = this.presentationTuning;
    const responseFrames = Math.max(tuning.turnLagAverageFrames, MIN_TURN_RESPONSE_FRAMES);
    const responseTime = responseFrames / 60;
    const frameLagSeconds = Math.max(responseFrames - 1, 0) / 120;
    const maxRadians = THREE.MathUtils.degToRad(tuning.turnLagMaxDegrees);

    if (!this.hasPreviousViewAngles) {
      this.hasPreviousViewAngles = true;
      this.previousViewPitch = view.pitch;
      this.previousViewYaw = view.yaw;
      this.debugRawTurnLagEuler.set(0, 0, 0, 'YXZ');
      this.turnLagRotation.identity();
      return;
    }

    const safeDelta = Math.max(delta, 1 / 240);
    const pitchVelocity = angleDelta(this.previousViewPitch, view.pitch) / safeDelta;
    const yawVelocity = angleDelta(this.previousViewYaw, view.yaw) / safeDelta;
    const rawPitchTarget = pitchVelocity * frameLagSeconds * tuning.turnLagScale;
    const rawYawTarget = yawVelocity * frameLagSeconds * tuning.turnLagScale;
    const pitchTarget = smoothTurnLagLimit(rawPitchTarget, maxRadians);
    const yawTarget = smoothTurnLagLimit(rawYawTarget, maxRadians);
    const follow = 1 - Math.exp(-safeDelta / responseTime);

    this.turnLagPitch += (pitchTarget - this.turnLagPitch) * follow;
    this.turnLagYaw += (yawTarget - this.turnLagYaw) * follow;
    this.previousViewPitch = view.pitch;
    this.previousViewYaw = view.yaw;
    this.debugRawTurnLagEuler.set(rawPitchTarget, rawYawTarget, 0, 'YXZ');

    this.turnLagEuler.set(this.turnLagPitch, this.turnLagYaw, 0, 'YXZ');
    this.turnLagRotation.setFromEuler(this.turnLagEuler);
  }
}

function createPresentationTuning(tuning: Partial<WeaponPresentationTuning> = {}): WeaponPresentationTuning {
  const candidate = { ...DEFAULT_PRESENTATION_TUNING, ...tuning };

  return {
    bobLateralScale: nonNegativeOrDefault(candidate.bobLateralScale, DEFAULT_PRESENTATION_TUNING.bobLateralScale),
    bobVerticalScale: nonNegativeOrDefault(candidate.bobVerticalScale, DEFAULT_PRESENTATION_TUNING.bobVerticalScale),
    idleBreathIntensity: nonNegativeOrDefault(candidate.idleBreathIntensity, DEFAULT_PRESENTATION_TUNING.idleBreathIntensity),
    idleBreathScale: nonNegativeOrDefault(candidate.idleBreathScale, DEFAULT_PRESENTATION_TUNING.idleBreathScale),
    landingDropScale: nonNegativeOrDefault(candidate.landingDropScale, DEFAULT_PRESENTATION_TUNING.landingDropScale),
    movementLagDuration: Math.max(
      finiteOrDefault(candidate.movementLagDuration, DEFAULT_PRESENTATION_TUNING.movementLagDuration),
      MIN_MOVEMENT_LAG_DURATION,
    ),
    movementLagMax: nonNegativeOrDefault(candidate.movementLagMax, DEFAULT_PRESENTATION_TUNING.movementLagMax),
    movementLagScale: nonNegativeOrDefault(candidate.movementLagScale, DEFAULT_PRESENTATION_TUNING.movementLagScale),
    speedReference: Math.max(finiteOrDefault(candidate.speedReference, DEFAULT_PRESENTATION_TUNING.speedReference), MIN_SPEED_REFERENCE),
    turnLagAverageFrames: THREE.MathUtils.clamp(
      Math.round(finiteOrDefault(candidate.turnLagAverageFrames, DEFAULT_PRESENTATION_TUNING.turnLagAverageFrames)),
      MIN_TURN_RESPONSE_FRAMES,
      MAX_TURN_RESPONSE_FRAMES,
    ),
    turnLagMaxDegrees: nonNegativeOrDefault(candidate.turnLagMaxDegrees, DEFAULT_PRESENTATION_TUNING.turnLagMaxDegrees),
    turnLagScale: nonNegativeOrDefault(candidate.turnLagScale, DEFAULT_PRESENTATION_TUNING.turnLagScale),
  };
}

function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(from - to), Math.cos(from - to));
}

function smoothTurnLagLimit(value: number, maxMagnitude: number) {
  if (!Number.isFinite(value) || maxMagnitude <= 0) {
    return 0;
  }

  return Math.tanh(value / maxMagnitude) * maxMagnitude;
}

function createMovementLagEvents(): MovementLagEvent[] {
  return Array.from({ length: MAX_MOVEMENT_LAG_EVENTS }, () => ({
    time: Number.NEGATIVE_INFINITY,
    x: 0,
    y: 0,
    z: 0,
  }));
}

function finiteOrDefault(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

function nonNegativeOrDefault(value: number, fallback: number) {
  return Math.max(finiteOrDefault(value, fallback), 0);
}

function sanitizeMoveAxis(value: number) {
  return Number.isFinite(value) ? THREE.MathUtils.clamp(value, -1, 1) : 0;
}
