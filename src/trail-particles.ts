import * as THREE from 'three';
import { MeshLine } from 'makio-meshline';

const DEFAULT_COLOR = 0xffe2a8;
const DEFAULT_GRADIENT_COLOR = 0xff7a2f;
const DEFAULT_LENGTH = 10;
const DEFAULT_MAX_PARTICLES = 32;
const DEFAULT_MAX_TRAVEL_DISTANCE = Number.POSITIVE_INFINITY;
const DEFAULT_OPACITY = 0.9;
const DEFAULT_RENDER_ORDER = 20;
const DEFAULT_SPEED = 100;//1400;
const DEFAULT_THICKNESS = 2.5;
const LINE_POSITION_COMPONENTS = 6;
const MIN_DISTANCE = 0.001;

export type TrailParticleConfig = {
  color?: THREE.ColorRepresentation;
  depthTest?: boolean;
  gradientColor?: THREE.ColorRepresentation;
  maxParticles?: number;
  maxTravelDistance?: number;
  opacity?: number;
  sizeAttenuation?: boolean;
  speed?: number;
  thickness?: number;
  trailLength?: number;
};

export type WeaponFireTrailConfig = TrailParticleConfig & {
  enabled?: boolean;
  firePlaneName?: string;
};

export type TrailParticleEmission = {
  config?: TrailParticleConfig;
  end: THREE.Vector3;
  start: THREE.Vector3;
};

type ActiveTrailParticle = {
  age: number;
  config: Required<TrailParticleConfig>;
  direction: THREE.Vector3;
  distance: number;
  line: MeshLine;
  positions: Float32Array;
  start: THREE.Vector3;
};

export class TrailParticles {
  readonly object = new THREE.Group();

  private readonly active: ActiveTrailParticle[] = [];
  private readonly inactive: MeshLine[] = [];
  private readonly lineEnd = new THREE.Vector3();
  private readonly lineStart = new THREE.Vector3();

  private height: number;
  private width: number;

  constructor(width = window.innerWidth, height = window.innerHeight) {
    this.object.name = 'trail-particles';
    this.width = width;
    this.height = height;
  }

  dispose() {
    for (const particle of this.active) {
      particle.line.dispose();
    }

    for (const line of this.inactive) {
      line.dispose();
    }

    this.active.length = 0;
    this.inactive.length = 0;
    this.object.removeFromParent();
  }

  emit({ config, end, start }: TrailParticleEmission) {
    const resolvedConfig = createTrailParticleConfig(config);
    const targetDistance = start.distanceTo(end);
    const distance = Math.min(targetDistance, resolvedConfig.maxTravelDistance);

    if (distance < MIN_DISTANCE) {
      return;
    }

    while (this.active.length >= resolvedConfig.maxParticles) {
      this.releaseParticle(this.active.shift());
    }

    const line = this.acquireLine(resolvedConfig);
    const particle: ActiveTrailParticle = {
      age: 0,
      config: resolvedConfig,
      direction: end.clone().sub(start).normalize(),
      distance,
      line,
      positions: new Float32Array(LINE_POSITION_COMPONENTS),
      start: start.clone(),
    };

    this.setLinePositions(particle, 0, 0);
    line.visible = true;
    this.active.push(particle);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;

    for (const particle of this.active) {
      particle.line.resize(width, height);
    }

    for (const line of this.inactive) {
      line.resize(width, height);
    }
  }

  update(delta: number) {
    if (this.active.length === 0) {
      return;
    }

    const safeDelta = Math.max(delta, 0);

    for (let index = this.active.length - 1; index >= 0; index -= 1) {
      const particle = this.active[index];

      particle.age += safeDelta;

      const travelDistance = particle.age * particle.config.speed;
      const headDistance = Math.min(travelDistance + particle.config.trailLength, particle.distance);
      const tailDistance = Math.min(travelDistance, particle.distance);

      this.setLinePositions(particle, tailDistance, headDistance);

      if (tailDistance >= particle.distance) {
        this.active.splice(index, 1);
        this.releaseParticle(particle);
      }
    }
  }

  private acquireLine(config: Required<TrailParticleConfig>) {
    const line = this.inactive.pop() ?? this.createLine();

    line
      .color(config.color)
      .gradientColor(config.gradientColor)
      .lineWidth(config.thickness)
      .opacity(config.opacity)
      .sizeAttenuation(config.sizeAttenuation);
    line.resize(this.width, this.height);
    configureLineMaterial(line, config);

    if (line.parent === null) {
      this.object.add(line as unknown as THREE.Object3D);
    }

    return line;
  }

  private createLine() {
    const line = new MeshLine().configure({
      color: DEFAULT_COLOR,
      dynamic: true,
      frustumCulled: false,
      gradientColor: DEFAULT_GRADIENT_COLOR,
      lineWidth: DEFAULT_THICKNESS,
      lines: new Float32Array(LINE_POSITION_COMPONENTS),
      opacity: DEFAULT_OPACITY,
      renderHeight: this.height,
      renderWidth: this.width,
      sizeAttenuation: false,
      transparent: true,
    });

    line.name = 'fire-trail-particle';
    line.renderOrder = DEFAULT_RENDER_ORDER;
    line.visible = false;
    line.build();
    line.setFrustumCulled(false);
    configureLineMaterial(line, createTrailParticleConfig());

    return line;
  }

  private releaseParticle(particle: ActiveTrailParticle | undefined) {
    if (particle === undefined) {
      return;
    }

    particle.line.visible = false;
    particle.line.opacity(0);
    this.inactive.push(particle.line);
  }

  private setLinePositions(particle: ActiveTrailParticle, tailDistance: number, headDistance: number) {
    this.lineStart.copy(particle.start).addScaledVector(particle.direction, tailDistance);
    this.lineEnd.copy(particle.start).addScaledVector(particle.direction, headDistance);
    particle.positions[0] = this.lineStart.x;
    particle.positions[1] = this.lineStart.y;
    particle.positions[2] = this.lineStart.z;
    particle.positions[3] = this.lineEnd.x;
    particle.positions[4] = this.lineEnd.y;
    particle.positions[5] = this.lineEnd.z;
    particle.line.setPositions(particle.positions);
  }
}

function configureLineMaterial(line: MeshLine, config: Required<TrailParticleConfig>) {
  const material = line.material as THREE.Material;

  material.depthTest = config.depthTest;
  material.depthWrite = false;
  material.toneMapped = false;
  material.transparent = true;
  material.blending = THREE.AdditiveBlending;
  material.needsUpdate = true;
}

function createTrailParticleConfig(config: TrailParticleConfig = {}): Required<TrailParticleConfig> {
  return {
    color: config.color ?? DEFAULT_COLOR,
    depthTest: config.depthTest ?? false,
    gradientColor: config.gradientColor ?? DEFAULT_GRADIENT_COLOR,
    maxParticles: Math.max(1, Math.ceil(config.maxParticles ?? DEFAULT_MAX_PARTICLES)),
    maxTravelDistance: Math.max(config.maxTravelDistance ?? DEFAULT_MAX_TRAVEL_DISTANCE, MIN_DISTANCE),
    opacity: THREE.MathUtils.clamp(config.opacity ?? DEFAULT_OPACITY, 0, 1),
    sizeAttenuation: config.sizeAttenuation ?? false,
    speed: Math.max(config.speed ?? DEFAULT_SPEED, MIN_DISTANCE),
    thickness: Math.max(config.thickness ?? DEFAULT_THICKNESS, MIN_DISTANCE),
    trailLength: Math.max(config.trailLength ?? DEFAULT_LENGTH, MIN_DISTANCE),
  };
}
