import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ViewFrameState } from './fps-camera';
import type { WeaponCycleOffset } from './weapon-cycle';

const DEFAULT_BASE_OFFSET = new THREE.Vector3(0.112, -0.115, -0.257);
const DEFAULT_BASE_ROTATION = new THREE.Euler(0, Math.PI, 0, 'YXZ');
const DEFAULT_TARGET_SIZE = 0.48;
const MIN_SPEED_REFERENCE = 0.01;

const DEFAULT_PRESENTATION_TUNING: WeaponPresentationTuning = {
  bobLateralScale: 0.03,
  bobVerticalScale: 0.007,
  landingDropScale: 0.08,
  movementLagMax: 0.08,
  movementLagScale: 0.005,
  speedReference: 20,
  turnLagPitchScale: 0.014,
  turnLagSmoothing: 2.25,
  turnLagYawScale: 0.0002,
};

export type WeaponPresentationTuning = {
  bobLateralScale: number;
  bobVerticalScale: number;
  landingDropScale: number;
  movementLagMax: number;
  movementLagScale: number;
  speedReference: number;
  turnLagPitchScale: number;
  turnLagSmoothing: number;
  turnLagYawScale: number;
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
  playerAcceleration: THREE.Vector3;
  bobPhase: number;
  bobSin: number;
  lookDelta: THREE.Vector2;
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
  private readonly loader = new GLTFLoader();
  private readonly localOffset = new THREE.Vector3();
  private readonly localRotation = new THREE.Quaternion();
  private readonly modelRotation = new THREE.Quaternion();
  private readonly movementLag = new THREE.Vector3();
  private readonly smoothedLookDelta = new THREE.Vector2();
  private readonly targetSize: number;
  private readonly turnLagRotation = new THREE.Quaternion();
  private readonly url: string;
  private baseScale: number;
  private presentationTuning: WeaponPresentationTuning;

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
    this.updateCameraAxes(frame.view.quaternion);
    this.updateLocalOffset(frame);
    this.updateTurnLag(delta, frame.lookDelta);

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
      .multiply(this.modelRotation)
      .multiply(this.turnLagRotation)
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

  private updateLocalOffset(frame: WeaponPresentationFrame) {
    const tuning = this.presentationTuning;
    const horizontalSpeed = Math.hypot(frame.playerVelocity.x, frame.playerVelocity.z);
    const speedFraction = THREE.MathUtils.clamp(horizontalSpeed / tuning.speedReference, 0, 1);
    const accelRight = frame.playerAcceleration.dot(this.cameraRight);
    const accelForward = frame.playerAcceleration.dot(this.cameraForward);
    const bobX = Math.sin(frame.bobPhase) * tuning.bobLateralScale * speedFraction;
    const bobY = frame.bobSin * tuning.bobVerticalScale * speedFraction;

    this.movementLag.set(
      THREE.MathUtils.clamp(-accelRight * tuning.movementLagScale, -tuning.movementLagMax, tuning.movementLagMax),
      0,
      THREE.MathUtils.clamp(-accelForward * tuning.movementLagScale, -tuning.movementLagMax, tuning.movementLagMax),
    );

    this.localOffset.copy(this.baseOffset);
    this.localOffset.x += bobX + this.movementLag.x;
    this.localOffset.y += bobY + this.movementLag.y - frame.landingImpulse * tuning.landingDropScale;
    this.localOffset.z += this.movementLag.z;
  }

  private updateTurnLag(delta: number, lookDelta: THREE.Vector2) {
    const tuning = this.presentationTuning;

    this.smoothedLookDelta.lerp(lookDelta, Math.min(delta * tuning.turnLagSmoothing, 1));
    this.turnLagRotation.setFromEuler(
      new THREE.Euler(
        this.smoothedLookDelta.y * tuning.turnLagPitchScale,
        -this.smoothedLookDelta.x * tuning.turnLagYawScale,
        0,
        'YXZ',
      ),
    );
  }
}

function createPresentationTuning(tuning: Partial<WeaponPresentationTuning> = {}): WeaponPresentationTuning {
  const candidate = { ...DEFAULT_PRESENTATION_TUNING, ...tuning };

  return {
    bobLateralScale: nonNegativeOrDefault(candidate.bobLateralScale, DEFAULT_PRESENTATION_TUNING.bobLateralScale),
    bobVerticalScale: nonNegativeOrDefault(candidate.bobVerticalScale, DEFAULT_PRESENTATION_TUNING.bobVerticalScale),
    landingDropScale: nonNegativeOrDefault(candidate.landingDropScale, DEFAULT_PRESENTATION_TUNING.landingDropScale),
    movementLagMax: nonNegativeOrDefault(candidate.movementLagMax, DEFAULT_PRESENTATION_TUNING.movementLagMax),
    movementLagScale: nonNegativeOrDefault(candidate.movementLagScale, DEFAULT_PRESENTATION_TUNING.movementLagScale),
    speedReference: Math.max(finiteOrDefault(candidate.speedReference, DEFAULT_PRESENTATION_TUNING.speedReference), MIN_SPEED_REFERENCE),
    turnLagPitchScale: nonNegativeOrDefault(candidate.turnLagPitchScale, DEFAULT_PRESENTATION_TUNING.turnLagPitchScale),
    turnLagSmoothing: nonNegativeOrDefault(candidate.turnLagSmoothing, DEFAULT_PRESENTATION_TUNING.turnLagSmoothing),
    turnLagYawScale: nonNegativeOrDefault(candidate.turnLagYawScale, DEFAULT_PRESENTATION_TUNING.turnLagYawScale),
  };
}

function finiteOrDefault(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

function nonNegativeOrDefault(value: number, fallback: number) {
  return Math.max(finiteOrDefault(value, fallback), 0);
}
