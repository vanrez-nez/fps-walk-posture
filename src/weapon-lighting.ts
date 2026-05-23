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

export type WeaponFirePlaneConfig = {
  color?: THREE.ColorRepresentation;
  depthTest?: boolean;
  depthWrite?: boolean;
  durationFrames: number;
  name?: string;
  opacity?: number;
  opacityVariance?: number;
  position: THREE.Vector3;
  renderOrder?: number;
  rotation?: THREE.Euler;
  rotationZVariance?: number;
  size: THREE.Vector2;
  scaleVariance?: number | THREE.Vector2;
  textureUrl: string;
};

type ActiveWeaponLightFlash = {
  light: THREE.PointLight;
  remainingFrames: number;
  restoreVisible: boolean;
};

type ActiveWeaponFirePlaneFlash = {
  plane: WeaponFirePlane;
  remainingFrames: number;
  restoreOpacity: number;
  restoreRotationZ: number;
  restoreScaleX: number;
  restoreScaleY: number;
  restoreVisible: boolean;
};

type WeaponFirePlane = {
  durationFrames: number;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  opacityVariance: number;
  rotationZVariance: number;
  scaleVariance: THREE.Vector2;
};

export type WeaponFirePlaneMesh = WeaponFirePlane['mesh'];

export class WeaponLighting {
  readonly object = new THREE.Group();
  readonly lightObject = new THREE.Group();

  private readonly activeFirePlaneFlashes = new Map<string, ActiveWeaponFirePlaneFlash>();
  private readonly activeFlashes = new Map<string, ActiveWeaponLightFlash>();
  private readonly firePlaneGeometry = new THREE.PlaneGeometry(1, 1);
  private readonly firePlanes: WeaponFirePlane[] = [];
  private readonly firePlanesByName = new Map<string, WeaponFirePlane>();
  private readonly firePlaneTextures = new Map<string, THREE.Texture>();
  private readonly lights: THREE.PointLight[] = [];
  private readonly lightsByName = new Map<string, THREE.PointLight>();
  private readonly textureLoader = new THREE.TextureLoader();

  constructor(configs: WeaponLightConfig[], firePlaneConfigs: WeaponFirePlaneConfig[] = []) {
    this.object.name = 'weapon-fire-effects';
    this.object.layers.set(WEAPON_RENDER_LAYER);
    this.lightObject.name = 'weapon-lighting';
    this.lightObject.layers.set(WEAPON_RENDER_LAYER);
    this.setLights(configs);
    this.setFirePlanes(firePlaneConfigs);
  }

  dispose() {
    this.clearLights();
    this.clearFirePlanes();
    this.disposeFirePlaneTextures();
    this.firePlaneGeometry.dispose();
    this.object.removeFromParent();
    this.lightObject.removeFromParent();
  }

  getLights(): readonly THREE.PointLight[] {
    return this.lights;
  }

  getFirePlaneMeshes(): readonly WeaponFirePlaneMesh[] {
    return this.firePlanes.map((plane) => plane.mesh);
  }

  getFireOrigin(target = new THREE.Vector3(), firePlaneName?: string): THREE.Vector3 {
    const firePlane = firePlaneName !== undefined
      ? this.firePlanesByName.get(firePlaneName)
      : this.firePlanes[0];

    if (firePlane !== undefined) {
      firePlane.mesh.updateWorldMatrix(true, false);
      return firePlane.mesh.getWorldPosition(target);
    }

    this.object.updateWorldMatrix(true, false);
    return this.object.getWorldPosition(target);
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

      this.lightObject.add(light);
      this.lights.push(light);
      this.lightsByName.set(light.name, light);
    }
  }

  setFirePlanes(configs: readonly WeaponFirePlaneConfig[]) {
    this.clearFirePlanes();

    configs.forEach((config, index) => {
      const texture = this.getFirePlaneTexture(config.textureUrl);
      const material = new THREE.MeshBasicMaterial({
        blending: THREE.AdditiveBlending,
        color: config.color ?? 0xffffff,
        depthTest: config.depthTest ?? true,
        depthWrite: config.depthWrite ?? false,
        map: texture,
        opacity: config.opacity ?? 1,
        side: THREE.DoubleSide,
        toneMapped: false,
        transparent: true,
      });
      const mesh = new THREE.Mesh(this.firePlaneGeometry, material);
      const name = config.name ?? `weapon-fire-plane-${index + 1}`;

      mesh.name = name;
      mesh.position.copy(config.position);
      mesh.rotation.copy(config.rotation ?? new THREE.Euler(0, 0, 0, 'YXZ'));
      mesh.scale.set(config.size.x, config.size.y, 1);
      mesh.renderOrder = config.renderOrder ?? 0;
      mesh.visible = false;
      mesh.layers.set(WEAPON_RENDER_LAYER);

      this.object.add(mesh);

      const plane: WeaponFirePlane = {
        durationFrames: Math.max(1, Math.ceil(config.durationFrames)),
        mesh,
        opacityVariance: sanitizeVariance(config.opacityVariance),
        rotationZVariance: sanitizeVariance(config.rotationZVariance),
        scaleVariance: normalizeScaleVariance(config.scaleVariance),
      };

      this.firePlanes.push(plane);
      this.firePlanesByName.set(name, plane);
    });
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

    this.flashFirePlanes();
  }

  updateFrame() {
    if (this.activeFlashes.size === 0 && this.activeFirePlaneFlashes.size === 0) {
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

    for (const [planeName, flash] of this.activeFirePlaneFlashes) {
      flash.plane.mesh.visible = true;
      flash.remainingFrames -= 1;

      if (flash.remainingFrames <= 0) {
        flash.plane.mesh.rotation.z = flash.restoreRotationZ;
        flash.plane.mesh.scale.set(flash.restoreScaleX, flash.restoreScaleY, 1);
        flash.plane.mesh.material.opacity = flash.restoreOpacity;
        flash.plane.mesh.visible = flash.restoreVisible;
        this.activeFirePlaneFlashes.delete(planeName);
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

  private clearFirePlanes() {
    this.activeFirePlaneFlashes.clear();

    for (const plane of this.firePlanes) {
      plane.mesh.material.dispose();
      plane.mesh.removeFromParent();
    }

    this.firePlanes.length = 0;
    this.firePlanesByName.clear();
  }

  private disposeFirePlaneTextures() {
    for (const texture of this.firePlaneTextures.values()) {
      texture.dispose();
    }

    this.firePlaneTextures.clear();
  }

  private flashFirePlanes() {
    for (const [planeName, plane] of this.firePlanesByName) {
      const existingFlash = this.activeFirePlaneFlashes.get(planeName);
      const restoreOpacity = existingFlash?.restoreOpacity ?? plane.mesh.material.opacity;
      const restoreRotationZ = existingFlash?.restoreRotationZ ?? plane.mesh.rotation.z;
      const restoreScaleX = existingFlash?.restoreScaleX ?? plane.mesh.scale.x;
      const restoreScaleY = existingFlash?.restoreScaleY ?? plane.mesh.scale.y;
      const restoreVisible = existingFlash?.restoreVisible ?? plane.mesh.visible;

      plane.mesh.rotation.z = restoreRotationZ + randomCentered(plane.rotationZVariance);
      plane.mesh.scale.set(
        Math.max(0, restoreScaleX + randomCentered(plane.scaleVariance.x)),
        Math.max(0, restoreScaleY + randomCentered(plane.scaleVariance.y)),
        1,
      );
      plane.mesh.material.opacity = THREE.MathUtils.clamp(
        restoreOpacity + randomCentered(plane.opacityVariance),
        0,
        1,
      );
      plane.mesh.visible = true;
      this.activeFirePlaneFlashes.set(planeName, {
        plane,
        remainingFrames: plane.durationFrames,
        restoreOpacity,
        restoreRotationZ,
        restoreScaleX,
        restoreScaleY,
        restoreVisible,
      });
    }
  }

  private getFirePlaneTexture(url: string) {
    const cachedTexture = this.firePlaneTextures.get(url);

    if (cachedTexture !== undefined) {
      return cachedTexture;
    }

    const texture = this.textureLoader.load(url);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;

    this.firePlaneTextures.set(url, texture);

    return texture;
  }
}

function normalizeScaleVariance(value: number | THREE.Vector2 | undefined) {
  if (value instanceof THREE.Vector2) {
    return new THREE.Vector2(sanitizeVariance(value.x), sanitizeVariance(value.y));
  }

  const uniformVariance = sanitizeVariance(value);

  return new THREE.Vector2(uniformVariance, uniformVariance);
}

function randomCentered(maxOffset: number) {
  return (Math.random() * 2 - 1) * maxOffset;
}

function sanitizeVariance(value: number | undefined) {
  if (!Number.isFinite(value) || value === undefined) {
    return 0;
  }

  return Math.max(0, value);
}
