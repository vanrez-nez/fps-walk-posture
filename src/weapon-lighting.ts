import * as THREE from 'three';
import { WEAPON_RENDER_LAYER } from './render-layers';

export type WeaponLightConfig = {
  color: THREE.ColorRepresentation;
  decay: number;
  distance: number;
  enabled?: boolean;
  intensity: number;
  name?: string;
  position: THREE.Vector3;
};

export type WeaponLightFlashConfig = {
  durationFrames: number;
  lightName: string;
};

type ActiveWeaponLightFlash = {
  light: THREE.PointLight;
  remainingFrames: number;
  restoreVisible: boolean;
};

export class WeaponLighting {
  readonly object = new THREE.Group();

  private readonly activeFlashes = new Map<string, ActiveWeaponLightFlash>();
  private readonly lights: THREE.PointLight[] = [];
  private readonly lightsByName = new Map<string, THREE.PointLight>();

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
      light.visible = config.enabled !== false;
      light.layers.set(WEAPON_RENDER_LAYER);

      this.object.add(light);
      this.lights.push(light);
      this.lightsByName.set(light.name, light);
    }
  }

  flash(configs: readonly WeaponLightFlashConfig[]) {
    for (const config of configs) {
      const light = this.lightsByName.get(config.lightName);

      if (light === undefined) {
        continue;
      }

      const existingFlash = this.activeFlashes.get(config.lightName);
      const restoreVisible = existingFlash?.restoreVisible ?? light.visible;

      light.visible = true;
      this.activeFlashes.set(config.lightName, {
        light,
        remainingFrames: Math.max(1, Math.ceil(config.durationFrames)),
        restoreVisible,
      });
    }
  }

  updateFrame() {
    if (this.activeFlashes.size === 0) {
      return;
    }

    for (const [lightName, flash] of this.activeFlashes) {
      flash.light.visible = true;
      flash.remainingFrames -= 1;

      if (flash.remainingFrames <= 0) {
        flash.light.visible = flash.restoreVisible;
        this.activeFlashes.delete(lightName);
      }
    }
  }

  private clearLights() {
    this.activeFlashes.clear();

    for (const light of this.lights) {
      light.removeFromParent();
    }

    this.lights.length = 0;
    this.lightsByName.clear();
  }
}
