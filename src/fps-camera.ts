import * as THREE from 'three';
import type { InputSnapshot } from './input';
import type { PlayerFrameState } from './player-physics';

const DEFAULT_FOV = 70;
const DEFAULT_HEIGHT = 1.7;
const DEFAULT_LOOK_SENSITIVITY = 0.002;
const LANDING_DIP_MAX = 0.09;
const MAX_PITCH = Math.PI / 2 - 0.02;
const MIN_PITCH = -Math.PI / 2 + 0.02;
const VIEW_BOB_PITCH_SCALE = 0.018;
const VIEW_BOB_ROLL_SCALE = 0.012;
const VIEW_BOB_VERTICAL_SCALE = 0.045;
const VIEW_BOB_SPEED_REFERENCE = 9;

export type FpsCameraOptions = {
  fov?: number;
  height?: number;
  lookSensitivity?: number;
  maxPitch?: number;
  minPitch?: number;
  startPosition?: THREE.Vector3;
};

export type ViewFrameState = {
  origin: THREE.Vector3;
  quaternion: THREE.Quaternion;
  yaw: number;
  pitch: number;
  viewBobOffset: THREE.Vector3;
  viewBobAngles: THREE.Euler;
  recoilAngles: THREE.Euler;
};

export class FpsCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly object = new THREE.Object3D();

  private readonly lookSensitivity: number;
  private readonly maxPitch: number;
  private readonly minPitch: number;
  private readonly recoilAngles = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly recoilStartAngles = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly viewBobAngles = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly viewBobOffset = new THREE.Vector3();
  private readonly viewFrame: ViewFrameState = createViewFrameState();

  private pitch = 0;
  private recoilDuration = 0;
  private recoilElapsed = 0;
  private yawValue = 0;

  constructor(options: FpsCameraOptions = {}) {
    const height = options.height ?? DEFAULT_HEIGHT;

    this.lookSensitivity = options.lookSensitivity ?? DEFAULT_LOOK_SENSITIVITY;
    this.minPitch = options.minPitch ?? MIN_PITCH;
    this.maxPitch = options.maxPitch ?? MAX_PITCH;

    this.camera = new THREE.PerspectiveCamera(
      options.fov ?? DEFAULT_FOV,
      window.innerWidth / window.innerHeight,
      0.01,
      5000,
    );
    this.camera.rotation.order = 'YXZ';

    this.object.position.copy(options.startPosition ?? new THREE.Vector3(0, height, 8));
    this.object.add(this.camera);
  }

  dispose() {}

  get yaw() {
    return this.yawValue;
  }

  addRecoil(angles: THREE.Euler, duration: number) {
    this.recoilStartAngles.copy(angles);
    this.recoilDuration = Math.max(duration, 0);
    this.recoilElapsed = 0;

    if (this.recoilDuration === 0) {
      this.recoilAngles.set(0, 0, 0, 'YXZ');
    }
  }

  setRecoilAngles(angles: THREE.Euler) {
    this.recoilDuration = 0;
    this.recoilElapsed = 0;
    this.recoilAngles.copy(angles);
  }

  getViewFrame(target = createViewFrameState()): ViewFrameState {
    target.origin.copy(this.viewFrame.origin);
    target.quaternion.copy(this.viewFrame.quaternion);
    target.yaw = this.viewFrame.yaw;
    target.pitch = this.viewFrame.pitch;
    target.viewBobOffset.copy(this.viewFrame.viewBobOffset);
    target.viewBobAngles.copy(this.viewFrame.viewBobAngles);
    target.recoilAngles.copy(this.viewFrame.recoilAngles);

    return target;
  }

  lookAt(target: THREE.Vector3) {
    const offset = target.clone().sub(this.object.position);
    const horizontalDistance = Math.hypot(offset.x, offset.z);

    this.yawValue = Math.atan2(-offset.x, -offset.z);
    this.pitch = THREE.MathUtils.clamp(Math.atan2(offset.y, horizontalDistance), this.minPitch, this.maxPitch);
    this.applyCameraTransform();
    this.camera.updateProjectionMatrix();
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(delta: number, input: InputSnapshot, playerFrame: PlayerFrameState): ViewFrameState {
    this.applyLookInput(input);
    return this.updateView(delta, playerFrame);
  }

  applyLookInput(input: InputSnapshot) {
    this.yawValue -= input.lookX * this.lookSensitivity;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - input.lookY * this.lookSensitivity,
      this.minPitch,
      this.maxPitch,
    );
  }

  updateView(delta: number, playerFrame: PlayerFrameState): ViewFrameState {
    this.updateViewBob(playerFrame);
    this.updateRecoil(delta);

    this.object.position.copy(playerFrame.position);
    this.applyCameraTransform();
    this.object.updateMatrixWorld(true);

    this.viewFrame.origin.copy(this.object.position);
    this.camera.getWorldQuaternion(this.viewFrame.quaternion);
    this.viewFrame.yaw = this.yawValue;
    this.viewFrame.pitch = this.pitch;
    this.viewFrame.viewBobOffset.copy(this.viewBobOffset);
    this.viewFrame.viewBobAngles.copy(this.viewBobAngles);
    this.viewFrame.recoilAngles.copy(this.recoilAngles);

    return this.getViewFrame();
  }

  private applyCameraTransform() {
    this.object.rotation.y = this.yawValue;
    this.camera.rotation.x = this.pitch + this.recoilAngles.x;
    this.camera.rotation.y = this.recoilAngles.y;
    this.camera.rotation.z = this.recoilAngles.z;
  }

  private updateRecoil(delta: number) {
    if (this.recoilDuration === 0) {
      return;
    }

    this.recoilElapsed += delta;

    const remaining = THREE.MathUtils.clamp(1 - this.recoilElapsed / this.recoilDuration, 0, 1);
    const scale = remaining * remaining;

    this.recoilAngles.set(
      this.recoilStartAngles.x * scale,
      this.recoilStartAngles.y * scale,
      this.recoilStartAngles.z * scale,
      'YXZ',
    );

    if (remaining === 0) {
      this.recoilDuration = 0;
      this.recoilElapsed = 0;
      this.recoilAngles.set(0, 0, 0, 'YXZ');
    }
  }

  private updateViewBob(playerFrame: PlayerFrameState) {
    const speedFraction = THREE.MathUtils.clamp(playerFrame.horizontalSpeed / VIEW_BOB_SPEED_REFERENCE, 0, 1);
    const bobAmount = playerFrame.bobSin * speedFraction;
    const rollSign = Math.sin(playerFrame.bobPhase) >= 0 ? 1 : -1;

    this.viewBobOffset.set(0, bobAmount * VIEW_BOB_VERTICAL_SCALE, 0);
    this.viewBobOffset.y -= playerFrame.landingImpulse * LANDING_DIP_MAX;

    this.viewBobAngles.set(
      bobAmount * VIEW_BOB_PITCH_SCALE,
      0,
      rollSign * bobAmount * VIEW_BOB_ROLL_SCALE,
      'YXZ',
    );
  }
}

function createViewFrameState(): ViewFrameState {
  return {
    origin: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    yaw: 0,
    pitch: 0,
    viewBobOffset: new THREE.Vector3(),
    viewBobAngles: new THREE.Euler(0, 0, 0, 'YXZ'),
    recoilAngles: new THREE.Euler(0, 0, 0, 'YXZ'),
  };
}
