import * as THREE from 'three';
import { RenderPipeline } from 'three/webgpu';
import type { Node, WebGPURenderer } from 'three/webgpu';
import {
  Fn,
  Loop,
  blendColor,
  convertToTexture,
  float,
  int,
  interleavedGradientNoise,
  pass,
  screenCoordinate,
  screenSize,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl';
import type { ViewFrameState } from './fps-camera';

const DEFAULT_TURN_BLUR_OPTIONS: TurnBlurOptions = {
  attackSeconds: 0.035,
  deadzonePixels: 1.2,
  disableThresholdPixels: 0.03,
  easeOutPower: 2,
  easeOutSeconds: 0.16,
  enabled: false,
  maxPixels: 32,
  rampPower: 1.6,
  strength: 1,
};

const DIRECTIONAL_BLUR_TAPS = 8;

export type TurnBlurOptions = {
  attackSeconds: number;
  deadzonePixels: number;
  disableThresholdPixels: number;
  easeOutPower: number;
  easeOutSeconds: number;
  enabled: boolean;
  maxPixels: number;
  rampPower: number;
  strength: number;
};

export type PostEffectsOptions = {
  turnBlur?: Partial<TurnBlurOptions>;
  weaponLayer?: number;
  worldLayer?: number;
};

export type PostEffectsFrame = {
  camera: THREE.PerspectiveCamera;
  delta: number;
  view: ViewFrameState;
};

export class PostEffects {
  private readonly blurPixels = new THREE.Vector2();
  private readonly blurPixelsNode = uniform(this.blurPixels);
  private readonly compositeNode: Node<'vec4'>;
  private readonly renderSize = new THREE.Vector2();
  private readonly turnBlur: TurnBlurOptions;
  private readonly viewForward = new THREE.Vector3();
  private readonly weaponLayers = new THREE.Layers();
  private readonly weaponPass: ReturnType<typeof pass>;
  private readonly worldLayers = new THREE.Layers();
  private readonly worldPass: ReturnType<typeof pass>;

  private active = false;
  private blurNode: Node<'vec4'> | null = null;
  private currentBlurPixels = 0;
  private pipeline: RenderPipeline | null = null;
  private previousYaw: number | null = null;

  constructor(
    private readonly renderer: WebGPURenderer,
    worldScene: THREE.Scene,
    weaponScene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    options: PostEffectsOptions = {},
  ) {
    this.turnBlur = createTurnBlurOptions(options.turnBlur);
    this.worldLayers.set(options.worldLayer ?? 0);
    this.weaponLayers.set(options.weaponLayer ?? 1);
    this.worldPass = pass(worldScene, camera).setLayers(this.worldLayers);
    this.weaponPass = pass(weaponScene, camera).setLayers(this.weaponLayers);
    this.compositeNode = compositeViewPasses(this.worldPass.getTextureNode(), this.weaponPass.getTextureNode());
  }

  get hasEnabledEffects() {
    return this.turnBlur.enabled;
  }

  get isActive() {
    return this.active;
  }

  dispose() {
    this.pipeline?.dispose();
  }

  render() {
    this.ensurePipeline().render();
  }

  setTurnBlurEnabled(enabled: boolean) {
    this.turnBlur.enabled = enabled;
    this.resetTurnBlur();
  }

  setTurnBlurOptions(options: Partial<TurnBlurOptions>) {
    Object.assign(this.turnBlur, createTurnBlurOptions({
      ...this.turnBlur,
      ...options,
    }));

    if (!this.turnBlur.enabled) {
      this.resetTurnBlur();
    }
  }

  update(frame: PostEffectsFrame) {
    this.active = this.updateTurnBlur(frame);

    return this.active;
  }

  private resetTurnBlur() {
    this.active = false;
    this.currentBlurPixels = 0;
    this.previousYaw = null;
    this.blurPixels.set(0, 0);
  }

  private ensurePipeline() {
    if (this.pipeline !== null) {
      this.updatePipelineOutputNode(this.pipeline);
      return this.pipeline;
    }

    this.pipeline = new RenderPipeline(this.renderer);
    this.updatePipelineOutputNode(this.pipeline);

    return this.pipeline;
  }

  private updatePipelineOutputNode(pipeline: RenderPipeline) {
    const outputNode = this.active ? this.getBlurNode() : this.compositeNode;

    if (pipeline.outputNode === outputNode) {
      return;
    }

    pipeline.outputNode = outputNode;
    pipeline.needsUpdate = true;
  }

  private getBlurNode() {
    if (this.blurNode === null) {
      this.blurNode = directionalTurnBlur(this.compositeNode, this.blurPixelsNode);
    }

    return this.blurNode;
  }

  private updateTurnBlur({ camera, delta, view }: PostEffectsFrame) {
    if (!this.turnBlur.enabled) {
      this.resetTurnBlur();
      return false;
    }

    const viewYaw = this.getViewYaw(view);

    if (this.previousYaw === null) {
      this.previousYaw = viewYaw;
      this.currentBlurPixels = 0;
      this.blurPixels.set(0, 0);
      return false;
    }

    const deltaYaw = shortestAngleDelta(this.previousYaw, viewYaw);
    this.previousYaw = viewYaw;
    this.renderer.getDrawingBufferSize(this.renderSize);

    const width = Math.max(this.renderSize.x, 1);
    const horizontalFov = getHorizontalFov(camera);
    const rawPixels = horizontalFov > 0
      ? (deltaYaw / horizontalFov) * width * this.turnBlur.strength
      : 0;
    const targetBlurPixels = shapeBlurPixels(rawPixels, this.turnBlur);

    this.currentBlurPixels = easeBlurPixels(
      this.currentBlurPixels,
      targetBlurPixels,
      delta,
      this.turnBlur,
    );

    const active = Math.abs(this.currentBlurPixels) > this.turnBlur.disableThresholdPixels;
    const blurPixels = active ? this.currentBlurPixels : 0;

    this.blurPixels.set(blurPixels, 0);

    return active;
  }

  private getViewYaw(view: ViewFrameState) {
    this.viewForward.set(0, 0, -1).applyQuaternion(view.quaternion);

    return Math.atan2(-this.viewForward.x, -this.viewForward.z);
  }
}

const compositeViewPasses = Fn<[Node<'vec4'>, Node<'vec4'>], Node<'vec4'>>(([worldNode, weaponNode]) => {
  const sampleUv = uv();
  const worldTexture = convertToTexture(worldNode);
  const weaponTexture = convertToTexture(weaponNode);
  const worldColor = worldTexture.sample(sampleUv);
  const weaponColor = weaponTexture.sample(sampleUv);

  return blendColor(worldColor, weaponColor);
});

const directionalTurnBlur = Fn<[Node<'vec4'>, Node<'vec2'>], Node<'vec4'>>(([inputNode, blurPixels]) => {
  const textureNode = convertToTexture(inputNode);
  const sampleUv = uv();
  const texel = vec2(1).div(screenSize);
  const direction = vec2(blurPixels).mul(texel);
  const jitter = interleavedGradientNoise(screenCoordinate);
  const result = vec4(0).toVar();

  Loop({ start: int(0), end: int(DIRECTIONAL_BLUR_TAPS), type: 'int', condition: '<' }, ({ i }) => {
    const t = float(i).add(jitter).div(float(DIRECTIONAL_BLUR_TAPS));
    result.addAssign(textureNode.sample(sampleUv.add(direction.mul(t.sub(0.5)))));
  });

  return result.div(float(DIRECTIONAL_BLUR_TAPS));
});

function createTurnBlurOptions(options: Partial<TurnBlurOptions> = {}): TurnBlurOptions {
  const candidate = { ...DEFAULT_TURN_BLUR_OPTIONS, ...options };

  return {
    deadzonePixels: Math.max(finiteOrDefault(candidate.deadzonePixels, DEFAULT_TURN_BLUR_OPTIONS.deadzonePixels), 0),
    attackSeconds: Math.max(finiteOrDefault(candidate.attackSeconds, DEFAULT_TURN_BLUR_OPTIONS.attackSeconds), 0),
    disableThresholdPixels: Math.max(finiteOrDefault(candidate.disableThresholdPixels, DEFAULT_TURN_BLUR_OPTIONS.disableThresholdPixels), 0),
    easeOutPower: Math.max(finiteOrDefault(candidate.easeOutPower, DEFAULT_TURN_BLUR_OPTIONS.easeOutPower), 0.001),
    easeOutSeconds: Math.max(finiteOrDefault(candidate.easeOutSeconds, DEFAULT_TURN_BLUR_OPTIONS.easeOutSeconds), 0),
    enabled: candidate.enabled,
    maxPixels: Math.max(finiteOrDefault(candidate.maxPixels, DEFAULT_TURN_BLUR_OPTIONS.maxPixels), 0),
    rampPower: Math.max(finiteOrDefault(candidate.rampPower, DEFAULT_TURN_BLUR_OPTIONS.rampPower), 0.001),
    strength: Math.max(finiteOrDefault(candidate.strength, DEFAULT_TURN_BLUR_OPTIONS.strength), 0),
  };
}

function finiteOrDefault(value: number, fallback: number) {
  return Number.isFinite(value) ? value : fallback;
}

function getHorizontalFov(camera: THREE.PerspectiveCamera) {
  const verticalFov = THREE.MathUtils.degToRad(camera.fov);

  return 2 * Math.atan(Math.tan(verticalFov * 0.5) * camera.aspect);
}

function shapeBlurPixels(rawPixels: number, options: TurnBlurOptions) {
  const maxPixels = Math.max(options.maxPixels, 0);

  if (!Number.isFinite(rawPixels) || maxPixels === 0) {
    return 0;
  }

  const magnitude = Math.abs(rawPixels);
  const deadzone = Math.min(options.deadzonePixels, maxPixels);

  if (magnitude <= deadzone) {
    return 0;
  }

  const range = Math.max(maxPixels - deadzone, Number.EPSILON);
  const normalized = THREE.MathUtils.clamp((magnitude - deadzone) / range, 0, 1);
  const curved = Math.pow(normalized, options.rampPower) * maxPixels;

  return Math.sign(rawPixels) * curved;
}

function easeBlurPixels(current: number, target: number, delta: number, options: TurnBlurOptions) {
  if (!Number.isFinite(current) || !Number.isFinite(target)) {
    return 0;
  }

  const signChanged = current !== 0 && target !== 0 && Math.sign(current) !== Math.sign(target);
  const start = signChanged ? 0 : current;

  if (start === target) {
    return start;
  }

  const isIncreasing = Math.abs(target) > Math.abs(start);
  const seconds = isIncreasing ? options.attackSeconds : options.easeOutSeconds;
  const progress = seconds > 0 ? THREE.MathUtils.clamp(delta / seconds, 0, 1) : 1;
  const easedProgress = 1 - Math.pow(1 - progress, options.easeOutPower);

  return start + (target - start) * easedProgress;
}

function shortestAngleDelta(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
