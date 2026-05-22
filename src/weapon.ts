import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ViewFrameState } from './fps-camera';
import type { WeaponCycleOffset } from './weapon-cycle';

const BOB_LATERAL_SCALE = 0.018;
const BOB_VERTICAL_SCALE = 0.035;
const DEFAULT_BASE_OFFSET = new THREE.Vector3(0.112, -0.115, -0.257);
const DEFAULT_BASE_ROTATION = new THREE.Euler(0, Math.PI, 0, 'YXZ');
const DEFAULT_TARGET_SIZE = 0.48;
const LANDING_DROP_SCALE = 0.08;
const MOVEMENT_LAG_MAX = 0.08;
const MOVEMENT_LAG_SCALE = 0.008;
const SPEED_REFERENCE = 9;
const TURN_LAG_PITCH_SCALE = 0.0012;
const TURN_LAG_SMOOTHING = 18;
const TURN_LAG_YAW_SCALE = 0.0017;

export type WeaponOptions = {
  targetSize?: number;
  url: string;
  baseOffset?: THREE.Vector3;
  baseRotation?: THREE.Euler;
  baseScale?: number;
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

  constructor(options: WeaponOptions) {
    this.object.name = 'weapon';
    this.baseOffset = options.baseOffset?.clone() ?? DEFAULT_BASE_OFFSET.clone();
    this.baseRotation = options.baseRotation?.clone() ?? DEFAULT_BASE_ROTATION.clone();
    this.baseScale = options.baseScale ?? 1;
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
    const horizontalSpeed = Math.hypot(frame.playerVelocity.x, frame.playerVelocity.z);
    const speedFraction = THREE.MathUtils.clamp(horizontalSpeed / SPEED_REFERENCE, 0, 1);
    const accelRight = frame.playerAcceleration.dot(this.cameraRight);
    const accelForward = frame.playerAcceleration.dot(this.cameraForward);
    const bobX = Math.sin(frame.bobPhase) * BOB_LATERAL_SCALE * speedFraction;
    const bobY = frame.bobSin * BOB_VERTICAL_SCALE * speedFraction;

    this.movementLag.set(
      THREE.MathUtils.clamp(-accelRight * MOVEMENT_LAG_SCALE, -MOVEMENT_LAG_MAX, MOVEMENT_LAG_MAX),
      0,
      THREE.MathUtils.clamp(-accelForward * MOVEMENT_LAG_SCALE, -MOVEMENT_LAG_MAX, MOVEMENT_LAG_MAX),
    );

    this.localOffset.copy(this.baseOffset);
    this.localOffset.x += bobX + this.movementLag.x;
    this.localOffset.y += bobY + this.movementLag.y - frame.landingImpulse * LANDING_DROP_SCALE;
    this.localOffset.z += this.movementLag.z;
  }

  private updateTurnLag(delta: number, lookDelta: THREE.Vector2) {
    this.smoothedLookDelta.lerp(lookDelta, Math.min(delta * TURN_LAG_SMOOTHING, 1));
    this.turnLagRotation.setFromEuler(
      new THREE.Euler(
        this.smoothedLookDelta.y * TURN_LAG_PITCH_SCALE,
        -this.smoothedLookDelta.x * TURN_LAG_YAW_SCALE,
        0,
        'YXZ',
      ),
    );
  }
}
