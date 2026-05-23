import * as THREE from 'three';
import { TrailParticles } from './trail-particles';
import type { TrailParticleEmission } from './trail-particles';

export type ParticleSystem = {
  readonly object: THREE.Object3D;
  dispose(): void;
  resize?(width: number, height: number): void;
  update(delta: number): void;
};

export class ParticlesManager {
  readonly object = new THREE.Group();

  private readonly systems: ParticleSystem[] = [];
  private readonly trailParticles: TrailParticles;

  constructor(width = window.innerWidth, height = window.innerHeight) {
    this.object.name = 'particles-manager';
    this.trailParticles = new TrailParticles(width, height);
    this.register(this.trailParticles);
  }

  dispose() {
    for (const system of this.systems) {
      system.dispose();
    }

    this.systems.length = 0;
    this.object.removeFromParent();
  }

  emitTrail(emission: TrailParticleEmission) {
    this.trailParticles.emit(emission);
  }

  register(system: ParticleSystem) {
    this.systems.push(system);
    this.object.add(system.object);
  }

  resize(width: number, height: number) {
    for (const system of this.systems) {
      system.resize?.(width, height);
    }
  }

  update(delta: number) {
    for (const system of this.systems) {
      system.update(delta);
    }
  }
}
