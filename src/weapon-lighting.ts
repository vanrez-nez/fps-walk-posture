import * as THREE from 'three';
import { WEAPON_RENDER_LAYER } from './render-layers';

export type WeaponLightConfig = {
  color: THREE.ColorRepresentation;
  decay: number;
  distance: number;
  intensity: number;
  name?: string;
  position: THREE.Vector3;
};

export class WeaponLighting {
  readonly object = new THREE.Group();

  private readonly lights: THREE.PointLight[] = [];

  constructor(configs: WeaponLightConfig[]) {
    this.object.name = 'weapon-lighting';
    this.object.layers.set(WEAPON_RENDER_LAYER);
    this.setLights(configs);
  }

  dispose() {
    this.clearLights();
    this.object.removeFromParent();
  }

  getLights(): readonly THREE.PointLight[] {
    return this.lights;
  }

  setLights(configs: WeaponLightConfig[]) {
    this.clearLights();

    for (const config of configs) {
      const light = new THREE.PointLight(
        config.color,
        config.intensity,
        config.distance,
        config.decay,
      );

      light.name = config.name ?? 'weapon-light';
      light.position.copy(config.position);
      light.layers.set(WEAPON_RENDER_LAYER);

      this.object.add(light);
      this.lights.push(light);
    }
  }

  private clearLights() {
    for (const light of this.lights) {
      light.removeFromParent();
    }

    this.lights.length = 0;
  }
}
