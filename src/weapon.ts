import * as THREE from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { color, float, matcapUV, max, texture, vec3 } from 'three/tsl';
import { setLayerRecursive } from './render-layers';
import type { ViewFrameState } from './fps-camera';
import type { WeaponCycleOffset } from './weapon-cycle';
import type { WeaponRecoilFrame } from './weapon-recoil';

const DEFAULT_BASE_OFFSET = new THREE.Vector3(0.08, -0.12, -0.13);
const DEFAULT_BASE_ROTATION = new THREE.Euler(0, Math.PI, 0, 'YXZ');
const DEFAULT_MATCAP_COLOR = 0xdfe8f5;
const DEFAULT_MATCAP_HIGHLIGHT_THRESHOLD = 0.46;
const DEFAULT_MATCAP_INTENSITY = 0.48;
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
const PROCEDURAL_MATCAP_SIZE = 128;

const DEFAULT_PRESENTATION_TUNING: WeaponPresentationTuning = {
  bobFrequencyScale: 0.65,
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
  bobFrequencyScale: number;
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
  matcap?: Partial<WeaponMatcapOptions>;
  presentationTuning?: Partial<WeaponPresentationTuning>;
  renderLayer?: number;
};

export type WeaponMatcapOptions = {
  color: THREE.ColorRepresentation;
  enabled: boolean;
  highlightThreshold: number;
  intensity: number;
  texture?: THREE.Texture;
  textureUrl?: string;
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
  recoil: WeaponRecoilFrame;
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
  private readonly recoilRotation = new THREE.Quaternion();
  private readonly matcapMaterials: THREE.Material[] = [];
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly weaponMeshes: THREE.Mesh[] = [];
  private readonly debugRawTurnLagEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly debugTurnLagEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly targetSize: number;
  private readonly turnLagEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly turnLagRotation = new THREE.Quaternion();
  private readonly url: string;
  private baseScale: number;
  private hasPreviousViewAngles = false;
  private matcapOptions: WeaponMatcapOptions;
  private matcapTexture: THREE.Texture | null = null;
  private ownsMatcapTexture = false;
  private movementLagEventCount = 0;
  private nextMovementLagEvent = 0;
  private presentationTuning: WeaponPresentationTuning;
  private presentationTime = 0;
  private renderLayer: number | null;
  private hasPreviousBobPhase = false;
  private idleBreathWeight = 0;
  private previousBobPhase = 0;
  private previousMoveX = 0;
  private previousMoveZ = 0;
  private previousViewPitch = 0;
  private previousViewYaw = 0;
  private turnLagPitch = 0;
  private turnLagYaw = 0;
  private weaponBobPhase = 0;

  constructor(options: WeaponOptions) {
    this.object.name = 'weapon';
    this.baseOffset = options.baseOffset?.clone() ?? DEFAULT_BASE_OFFSET.clone();
    this.baseRotation = options.baseRotation?.clone() ?? DEFAULT_BASE_ROTATION.clone();
    this.baseScale = options.baseScale ?? 1;
    this.matcapOptions = createMatcapOptions(options.matcap);
    this.presentationTuning = createPresentationTuning(options.presentationTuning);
    this.renderLayer = options.renderLayer ?? null;
    this.targetSize = options.targetSize ?? DEFAULT_TARGET_SIZE;
    this.url = options.url;
    this.modelRotation.setFromEuler(this.baseRotation);
    this.object.scale.setScalar(this.baseScale);
    this.applyRenderLayer(this.object);
  }

  async load() {
    const gltf = await this.loader.loadAsync(this.url);
    const model = gltf.scene;

    this.weaponMeshes.length = 0;
    this.disposeMatcapMaterials();

    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData.weaponPbrMaterial = child.material;
        this.weaponMeshes.push(child);
      }
    });

    this.applyMatcapMaterials();
    this.normalizeViewModel(model);
    this.object.clear();
    this.object.add(model);
    this.applyRenderLayer(model);
  }

  dispose() {
    this.restorePbrMaterials();
    this.disposeMatcapMaterials();
    this.disposeMatcapMaterial();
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

  getBobFrequencyScale() {
    return this.presentationTuning.bobFrequencyScale;
  }

  getMatcapOptions(): WeaponMatcapOptions {
    return { ...this.matcapOptions };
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

  setMatcapOptions(options: Partial<WeaponMatcapOptions>) {
    const previousTexture = this.matcapOptions.texture;
    const previousTextureUrl = this.matcapOptions.textureUrl;

    this.matcapOptions = createMatcapOptions({
      ...this.matcapOptions,
      ...options,
    });

    if (previousTexture !== this.matcapOptions.texture || previousTextureUrl !== this.matcapOptions.textureUrl) {
      this.disposeMatcapMaterial();
    }

    this.applyMatcapMaterials();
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
    this.recoilRotation.setFromEuler(frame.recoil.weaponRotation);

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
      .multiply(this.recoilRotation)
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

  private applyRenderLayer(object: THREE.Object3D) {
    if (this.renderLayer === null) {
      return;
    }

    setLayerRecursive(object, this.renderLayer);
  }

  private applyMatcapMaterials() {
    this.restorePbrMaterials();
    this.disposeMatcapMaterials();

    if (!this.matcapOptions.enabled || this.matcapOptions.intensity <= 0) {
      return;
    }

    for (const mesh of this.weaponMeshes) {
      const sourceMaterial = getWeaponPbrMaterial(mesh);
      mesh.material = Array.isArray(sourceMaterial)
        ? sourceMaterial.map((material) => this.createPbrMatcapMaterial(material))
        : this.createPbrMatcapMaterial(sourceMaterial);
    }
  }

  private createPbrMatcapMaterial(source: THREE.Material) {
    if (!isStandardLikeMaterial(source)) {
      return source;
    }

    const material = new MeshStandardNodeMaterial();
    copyStandardMaterial(source, material);
    material.name = source.name ? `${source.name}-matcap` : 'weapon-pbr-matcap';
    material.emissiveNode = createMatcapHighlightNode(
      this.getMatcapTexture(),
      this.matcapOptions,
    );

    this.matcapMaterials.push(material);

    return material;
  }

  private disposeMatcapMaterials() {
    for (const material of this.matcapMaterials) {
      material.dispose();
    }

    this.matcapMaterials.length = 0;
  }

  private getMatcapTexture() {
    if (this.matcapTexture !== null) {
      return this.matcapTexture;
    }

    if (this.matcapOptions.texture !== undefined) {
      this.matcapTexture = this.matcapOptions.texture;
      this.ownsMatcapTexture = false;
      return this.matcapTexture;
    }

    if (this.matcapOptions.textureUrl !== undefined) {
      this.matcapTexture = this.textureLoader.load(this.matcapOptions.textureUrl);
      configureMatcapTexture(this.matcapTexture);
      this.ownsMatcapTexture = true;
      return this.matcapTexture;
    }

    this.matcapTexture = createProceduralMatcapTexture();
    this.ownsMatcapTexture = true;

    return this.matcapTexture;
  }

  private disposeMatcapMaterial() {
    if (this.ownsMatcapTexture) {
      this.matcapTexture?.dispose();
    }

    this.matcapTexture = null;
    this.ownsMatcapTexture = false;
  }

  private restorePbrMaterials() {
    for (const mesh of this.weaponMeshes) {
      const material = getWeaponPbrMaterial(mesh);
      mesh.material = material;
    }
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
    const weaponBobPhase = this.updateWeaponBobPhase(frame, tuning);
    const weaponBobSin = Math.sin(weaponBobPhase);
    const weaponBobAbsSin = Math.abs(weaponBobSin) * frame.bobFade;
    const bobX = weaponBobSin * frame.bobFade * tuning.bobLateralScale * speedFraction;
    const bobY = weaponBobAbsSin * tuning.bobVerticalScale * speedFraction;

    this.updateMovementLag(frame);
    this.updateIdleBreath(delta, frame, horizontalSpeed);

    this.localOffset.copy(this.baseOffset);
    this.localOffset.x += bobX + this.movementLag.x + this.idleBreathOffset.x + frame.recoil.weaponOffset.x;
    this.localOffset.y += bobY + this.movementLag.y + this.idleBreathOffset.y + frame.recoil.weaponOffset.y - frame.landingImpulse * tuning.landingDropScale;
    this.localOffset.z += this.movementLag.z + this.idleBreathOffset.z + frame.recoil.weaponOffset.z;
  }

  private updateWeaponBobPhase(frame: WeaponPresentationFrame, tuning: WeaponPresentationTuning) {
    if (frame.bobFade <= 0) {
      this.hasPreviousBobPhase = false;
      this.previousBobPhase = frame.bobPhase;
      this.weaponBobPhase = 0;
      return this.weaponBobPhase;
    }

    if (!this.hasPreviousBobPhase) {
      this.hasPreviousBobPhase = true;
      this.previousBobPhase = frame.bobPhase;
      return this.weaponBobPhase;
    }

    const phaseDelta = wrappedPhaseDelta(this.previousBobPhase, frame.bobPhase);
    this.weaponBobPhase = wrapPhase(this.weaponBobPhase + phaseDelta * tuning.bobFrequencyScale);
    this.previousBobPhase = frame.bobPhase;

    return this.weaponBobPhase;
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
    bobFrequencyScale: nonNegativeOrDefault(candidate.bobFrequencyScale, DEFAULT_PRESENTATION_TUNING.bobFrequencyScale),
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

function createMatcapOptions(options: Partial<WeaponMatcapOptions> = {}): WeaponMatcapOptions {
  return {
    color: options.color ?? DEFAULT_MATCAP_COLOR,
    enabled: options.enabled ?? true,
    highlightThreshold: THREE.MathUtils.clamp(
      finiteOrDefault(options.highlightThreshold, DEFAULT_MATCAP_HIGHLIGHT_THRESHOLD),
      0,
      0.95,
    ),
    intensity: THREE.MathUtils.clamp(
      finiteOrDefault(options.intensity, DEFAULT_MATCAP_INTENSITY),
      0,
      1,
    ),
    texture: options.texture,
    textureUrl: options.textureUrl,
  };
}

function createMatcapHighlightNode(matcapTexture: THREE.Texture, options: WeaponMatcapOptions) {
  const threshold = options.highlightThreshold;
  const highlightRange = Math.max(1 - threshold, Number.EPSILON);
  const matcapSample = texture(matcapTexture, matcapUV).rgb;
  const matcapHighlight = max(matcapSample.sub(float(threshold)), vec3(0)).div(float(highlightRange));
  const matcapColor = new THREE.Color(options.color);

  return matcapHighlight
    .mul(color(matcapColor))
    .mul(float(options.intensity));
}

function copyStandardMaterial(source: THREE.Material, target: MeshStandardNodeMaterial) {
  const sourcePbr = source as THREE.MeshStandardMaterial;
  const targetPbr = target as MeshStandardNodeMaterial & THREE.MeshStandardMaterial;

  targetPbr.name = sourcePbr.name;
  targetPbr.blending = sourcePbr.blending;
  targetPbr.side = sourcePbr.side;
  targetPbr.vertexColors = sourcePbr.vertexColors;
  targetPbr.opacity = sourcePbr.opacity;
  targetPbr.transparent = sourcePbr.transparent;
  targetPbr.depthFunc = sourcePbr.depthFunc;
  targetPbr.depthTest = sourcePbr.depthTest;
  targetPbr.depthWrite = sourcePbr.depthWrite;
  targetPbr.alphaTest = sourcePbr.alphaTest;
  targetPbr.alphaHash = sourcePbr.alphaHash;
  targetPbr.alphaToCoverage = sourcePbr.alphaToCoverage;
  targetPbr.premultipliedAlpha = sourcePbr.premultipliedAlpha;
  targetPbr.forceSinglePass = sourcePbr.forceSinglePass;
  targetPbr.colorWrite = sourcePbr.colorWrite;
  targetPbr.toneMapped = sourcePbr.toneMapped;
  targetPbr.dithering = sourcePbr.dithering;
  targetPbr.shadowSide = sourcePbr.shadowSide;
  targetPbr.polygonOffset = sourcePbr.polygonOffset;
  targetPbr.polygonOffsetFactor = sourcePbr.polygonOffsetFactor;
  targetPbr.polygonOffsetUnits = sourcePbr.polygonOffsetUnits;
  targetPbr.visible = sourcePbr.visible;

  targetPbr.color.copy(sourcePbr.color);
  targetPbr.roughness = sourcePbr.roughness;
  targetPbr.metalness = sourcePbr.metalness;
  targetPbr.map = sourcePbr.map;
  targetPbr.lightMap = sourcePbr.lightMap;
  targetPbr.lightMapIntensity = sourcePbr.lightMapIntensity;
  targetPbr.aoMap = sourcePbr.aoMap;
  targetPbr.aoMapIntensity = sourcePbr.aoMapIntensity;
  targetPbr.emissive.copy(sourcePbr.emissive);
  targetPbr.emissiveMap = sourcePbr.emissiveMap;
  targetPbr.emissiveIntensity = sourcePbr.emissiveIntensity;
  targetPbr.bumpMap = sourcePbr.bumpMap;
  targetPbr.bumpScale = sourcePbr.bumpScale;
  targetPbr.normalMap = sourcePbr.normalMap;
  targetPbr.normalMapType = sourcePbr.normalMapType;
  targetPbr.normalScale.copy(sourcePbr.normalScale);
  targetPbr.displacementMap = sourcePbr.displacementMap;
  targetPbr.displacementScale = sourcePbr.displacementScale;
  targetPbr.displacementBias = sourcePbr.displacementBias;
  targetPbr.roughnessMap = sourcePbr.roughnessMap;
  targetPbr.metalnessMap = sourcePbr.metalnessMap;
  targetPbr.alphaMap = sourcePbr.alphaMap;
  targetPbr.envMap = sourcePbr.envMap;
  targetPbr.envMapRotation.copy(sourcePbr.envMapRotation);
  targetPbr.envMapIntensity = sourcePbr.envMapIntensity;
  targetPbr.flatShading = sourcePbr.flatShading;
  targetPbr.fog = sourcePbr.fog;
  targetPbr.userData = { ...sourcePbr.userData };
}

function createProceduralMatcapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = PROCEDURAL_MATCAP_SIZE;
  canvas.height = PROCEDURAL_MATCAP_SIZE;

  const context = canvas.getContext('2d');

  if (context === null) {
    throw new Error('Unable to create weapon matcap texture.');
  }

  const image = context.createImageData(PROCEDURAL_MATCAP_SIZE, PROCEDURAL_MATCAP_SIZE);
  const lastPixel = PROCEDURAL_MATCAP_SIZE - 1;

  for (let y = 0; y < PROCEDURAL_MATCAP_SIZE; y += 1) {
    for (let x = 0; x < PROCEDURAL_MATCAP_SIZE; x += 1) {
      const nx = (x / lastPixel) * 2 - 1;
      const ny = (y / lastPixel) * 2 - 1;
      const radiusSq = nx * nx + ny * ny;
      const nz = Math.sqrt(Math.max(1 - radiusSq, 0));
      const facing = THREE.MathUtils.clamp(nz, 0, 1);
      const rim = Math.pow(1 - facing, 2.6) * 0.2;
      const broadHighlight = Math.pow(Math.max(nx * -0.25 + ny * -0.35 + nz * 0.9, 0), 5) * 0.42;
      const sharpHighlight = Math.pow(Math.max(nx * -0.45 + ny * -0.58 + nz * 0.68, 0), 32) * 1.15;
      const lowerReflection = Math.pow(Math.max(nx * 0.35 + ny * 0.72 + nz * 0.3, 0), 8) * 0.24;
      const shade = THREE.MathUtils.clamp(0.02 + facing * 0.18 + rim + broadHighlight + sharpHighlight + lowerReflection, 0, 1);
      const value = Math.round(shade * 255);
      const index = (y * PROCEDURAL_MATCAP_SIZE + x) * 4;

      image.data[index] = value;
      image.data[index + 1] = value;
      image.data[index + 2] = value;
      image.data[index + 3] = 255;
    }
  }

  context.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  configureMatcapTexture(texture);
  texture.name = 'procedural-weapon-matcap';

  return texture;
}

function configureMatcapTexture(texture: THREE.Texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
}

function getWeaponPbrMaterial(mesh: THREE.Mesh): THREE.Material | THREE.Material[] {
  const material = mesh.userData.weaponPbrMaterial as THREE.Material | THREE.Material[] | undefined;

  return material ?? mesh.material;
}

function isStandardLikeMaterial(material: THREE.Material): material is THREE.MeshStandardMaterial {
  const candidate = material as THREE.MeshStandardMaterial & {
    isMeshPhysicalMaterial?: boolean;
    isMeshStandardMaterial?: boolean;
  };

  return candidate.isMeshStandardMaterial === true || candidate.isMeshPhysicalMaterial === true;
}

function angleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(from - to), Math.cos(from - to));
}

function wrappedPhaseDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function wrapPhase(value: number) {
  const tau = Math.PI * 2;

  return ((value % tau) + tau) % tau;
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

function finiteOrDefault(value: number | undefined, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegativeOrDefault(value: number, fallback: number) {
  return Math.max(finiteOrDefault(value, fallback), 0);
}

function sanitizeMoveAxis(value: number) {
  return Number.isFinite(value) ? THREE.MathUtils.clamp(value, -1, 1) : 0;
}
