import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import Stats from 'three/examples/jsm/libs/stats.module.js';
import { FpsCamera } from './fps-camera';
import { InputController } from './input';
import { PlayerPhysics } from './player-physics';
import { Skybox } from './skybox';
import { Terrain } from './terrain';
import { Weapon } from './weapon';
import { BasicWeaponCycleController } from './weapon-cycle';
import { WeaponLighting } from './weapon-lighting';
import { DEFAULT_RENDER_LAYER, WEAPON_RENDER_LAYER } from './render-layers';
import type { LightingTheatreHelper } from './point-light-theatre-helpers';
import type { WeaponTheatreHelper } from './weapon-theatre-helpers';
import type { WeaponCycleOffset } from './weapon-cycle';
import type { WeaponLightConfig } from './weapon-lighting';
import type { PostEffectsOptions } from './post-effects';
import type { ViewFrameState } from './fps-camera';

const ENABLE_LIGHTING_THEATRE_HELPER = true;
const ENABLE_WEAPON_THEATRE_HELPERS = true;
const MODEL_URL = '/assets/models/ar23_liberator_helldivers_2/scene.gltf';
const MODEL_BASE_OFFSET = new THREE.Vector3(0.08, -0.12, -0.13);
const MODEL_BASE_ROTATION = new THREE.Euler(0, -Math.PI / 2, 0, 'YXZ');
const MODEL_BASE_SCALE = 1;
const MODEL_MATCAP_COLOR = 0xdfe8f5;
const MODEL_MATCAP_ENABLED = true;
const MODEL_MATCAP_INTENSITY = 0.28;
const MODEL_MATCAP_URL = '/assets/textures/matcap/metallic.png';
const GLOBAL_LIGHT_COLOR = 0xf3f7ff;
const GLOBAL_LIGHT_GROUND_COLOR = 0x4c5047;
const GLOBAL_LIGHT_INTENSITY = 0.05;
const PLAYER_LIGHT_COLOR = 0xf1f7ff;
const PLAYER_LIGHT_DECAY = 0.85;
const PLAYER_LIGHT_DISTANCE = 20;
const PLAYER_LIGHT_INTENSITY = 5;
const PLAYER_LIGHT_OFFSET = new THREE.Vector3(0, 5, 0);
const SUN_LIGHT_COLOR = 0xcce2ff;
const SUN_LIGHT_INTENSITY = 0.3;
const SUN_LIGHT_POSITION = new THREE.Vector3(5, 8, 4);
const SKYBOX_FALLBACK_COLOR = 0xaeb7bd;
const SKYBOX_RADIUS = 2400;
const SKYBOX_TEXTURE_URL = '/assets/textures/sky/dark_field.jpg';
const TERRAIN_COLOR_TINT = 0xffffff;
const TERRAIN_GRID_SIZE = 121;
const TERRAIN_MAP_URL = '/assets/textures/terrain/granite/diffuse.jpg';
const TERRAIN_METALNESS = 0.25;
const TERRAIN_NORMAL_MAP_URL = '/assets/textures/terrain/granite/normal.jpg';
const TERRAIN_NORMAL_STRENGTH = 2;
const TERRAIN_ROUGHNESS = 0.7;
const TERRAIN_TEXTURE_WORLD_SIZE = 20;
const TERRAIN_TILE_SIZE = 100;
const VIEWPORT_INFO_HIDE_DELAY_MS = 3000;
const POST_EFFECTS_OPTIONS: PostEffectsOptions = {
  turnBlur: {
    attackSeconds: 0.035,
    deadzonePixels: 5,
    disableThresholdPixels: 0.03,
    easeOutPower: 2,
    easeOutSeconds: 0.16,
    enabled: true,
    maxPixels: 16,
    rampPower: 1,
    strength: 1,
  },
};
const WEAPON_LIGHT_CONFIGS: WeaponLightConfig[] = [
  {
    name: 'weapon-key-light',
    color: 0xffeacb,
    decay: 5.3,
    distance: 2.25,
    intensity: 5.3,
    position: new THREE.Vector3(-0.35, -0.098, -1.55),
  },
  {
    name: 'weapon-fill-light',
    color: 0xd7e3ff,
    decay: 1.5,
    distance: 0.25,
    intensity: 1.12,
    position: new THREE.Vector3(-0, 0.145, -0.16),
  },
  {
    name: 'weapon-rim-light',
    color: 0xcddde2,
    decay: 1.24,
    distance: 1.11,
    intensity: 0.2,
    position: new THREE.Vector3(-0.22, -0.05, -1.05),
  },
];

export class Game {
  private readonly fpsCamera: FpsCamera;
  private readonly inputController: InputController;
  private readonly playerPhysics = new PlayerPhysics();
  private readonly playerLight = new THREE.PointLight(
    PLAYER_LIGHT_COLOR,
    PLAYER_LIGHT_INTENSITY,
    PLAYER_LIGHT_DISTANCE,
    PLAYER_LIGHT_DECAY,
  );
  private readonly environmentLight = new THREE.HemisphereLight(
    GLOBAL_LIGHT_COLOR,
    GLOBAL_LIGHT_GROUND_COLOR,
    GLOBAL_LIGHT_INTENSITY,
  );
  private readonly playerLightRig = new THREE.Object3D();
  private readonly renderer: WebGPURenderer;
  private readonly scene = new THREE.Scene();
  private readonly skybox = new Skybox({
    fallbackColor: SKYBOX_FALLBACK_COLOR,
    radius: SKYBOX_RADIUS,
    textureUrl: SKYBOX_TEXTURE_URL,
  });
  private readonly stats = new Stats();
  private readonly sunLight = new THREE.DirectionalLight(SUN_LIGHT_COLOR, SUN_LIGHT_INTENSITY);
  private readonly terrain = new Terrain({
    colorTint: TERRAIN_COLOR_TINT,
    gridSize: TERRAIN_GRID_SIZE,
    mapUrl: TERRAIN_MAP_URL,
    metalness: TERRAIN_METALNESS,
    normalMapUrl: TERRAIN_NORMAL_MAP_URL,
    normalStrength: TERRAIN_NORMAL_STRENGTH,
    roughness: TERRAIN_ROUGHNESS,
    textureWorldSize: TERRAIN_TEXTURE_WORLD_SIZE,
    tileSize: TERRAIN_TILE_SIZE,
  });
  private readonly weapon = new Weapon({
    url: MODEL_URL,
    baseOffset: MODEL_BASE_OFFSET,
    baseRotation: MODEL_BASE_ROTATION,
    baseScale: MODEL_BASE_SCALE,
    matcap: {
      color: MODEL_MATCAP_COLOR,
      enabled: MODEL_MATCAP_ENABLED,
      intensity: MODEL_MATCAP_INTENSITY,
      textureUrl: MODEL_MATCAP_URL,
    },
    renderLayer: WEAPON_RENDER_LAYER,
  });
  private readonly weaponLighting = new WeaponLighting(WEAPON_LIGHT_CONFIGS);
  private readonly weaponScene = new THREE.Scene();
  private readonly weaponCycle = new BasicWeaponCycleController();
  private readonly weaponCycleOffset: WeaponCycleOffset = {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };

  private frameId = 0;
  private isDisposed = false;
  private lastFrameTime = performance.now();
  private lightingTheatreHelper: LightingTheatreHelper | null = null;
  private postEffects: import('./post-effects').PostEffects | null = null;
  private resizeInfoTimeout = 0;
  private readonly viewportInfo = document.createElement('div');
  private weaponTheatreHelper: WeaponTheatreHelper | null = null;

  constructor(private readonly app: HTMLDivElement) {
    this.scene.background = new THREE.Color(0xaeb7bd);

    this.renderer = new WebGPURenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearAlpha(0);
    this.renderer.shadowMap.enabled = true;
    this.app.appendChild(this.renderer.domElement);

    this.stats.showPanel(0);
    this.stats.dom.style.cursor = 'none';
    this.app.appendChild(this.stats.dom);

    this.viewportInfo.className = 'viewport-info';
    this.app.appendChild(this.viewportInfo);

    this.inputController = new InputController(this.renderer.domElement);
    this.fpsCamera = new FpsCamera();
    this.fpsCamera.camera.layers.set(DEFAULT_RENDER_LAYER);
    this.playerLight.position.copy(PLAYER_LIGHT_OFFSET);

    this.app.dataset.modelLoaded = 'false';
    this.app.dataset.cameraMode = 'fps';

    this.addLighting();
    this.scene.add(this.fpsCamera.object);
    this.scene.add(this.skybox.object);
    this.scene.add(this.terrain.object);
    this.weaponScene.add(this.weapon.object);

    window.addEventListener('resize', this.handleResize);

    void this.loadWeapon();
    void this.loadLightingTheatreHelper();
    void this.loadWeaponTheatreHelpers();
    void this.startRenderer();
  }

  dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.resizeInfoTimeout);
    window.removeEventListener('resize', this.handleResize);
    this.inputController.dispose();
    this.fpsCamera.dispose();
    this.lightingTheatreHelper?.dispose();
    this.weaponTheatreHelper?.dispose();
    this.skybox.dispose();
    this.terrain.dispose();
    this.weapon.dispose();
    this.weaponLighting.dispose();
    this.postEffects?.dispose();
    this.stats.dom.remove();
    this.viewportInfo.remove();
    this.renderer.dispose();
  }

  private async startRenderer() {
    try {
      await this.renderer.init();
    } catch (error) {
      console.error('Failed to initialize renderer:', error);
      return;
    }

    if (this.isDisposed) {
      return;
    }

    await this.initializePostEffects();

    if (this.isDisposed) {
      return;
    }

    this.lastFrameTime = performance.now();
    this.animate();
  }

  private async initializePostEffects() {
    const { PostEffects } = await import('./post-effects');

    if (this.isDisposed) {
      return;
    }

    this.postEffects = new PostEffects(
      this.renderer,
      this.scene,
      this.weaponScene,
      this.fpsCamera.camera,
      {
        ...POST_EFFECTS_OPTIONS,
        weaponLayer: WEAPON_RENDER_LAYER,
        worldLayer: DEFAULT_RENDER_LAYER,
      },
    );
  }

  private addLighting() {
    this.scene.add(this.environmentLight);

    this.sunLight.position.copy(SUN_LIGHT_POSITION);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -10;
    this.sunLight.shadow.camera.right = 10;
    this.sunLight.shadow.camera.top = 10;
    this.sunLight.shadow.camera.bottom = -10;
    this.scene.add(this.sunLight);

    this.playerLightRig.name = 'player-light-rig';
    this.playerLightRig.add(this.playerLight);
    this.scene.add(this.playerLightRig);
    this.weaponScene.add(this.weaponLighting.object);
  }

  private animate = () => {
    this.frameId = requestAnimationFrame(this.animate);
    this.stats.begin();

    const now = performance.now();
    const delta = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    const input = this.inputController.sampleFrame();
    this.fpsCamera.applyLookInput(input);
    const playerFrame = this.playerPhysics.update(delta, input, this.terrain, this.fpsCamera.yaw);
    this.terrain.update(playerFrame.position);
    const viewFrame = this.fpsCamera.updateView(delta, playerFrame);
    this.skybox.update(viewFrame.origin);
    this.updateLightRigs(viewFrame);

    if (input.weaponSelect.slot !== null) {
      this.weaponCycle.requestSelect(input.weaponSelect.slot - 1);
    } else if (input.weaponSelect.next) {
      this.weaponCycle.requestNext();
    } else if (input.weaponSelect.previous) {
      this.weaponCycle.requestPrevious();
    }

    this.weaponCycle.update(delta);
    this.weapon.update(
      delta,
      {
        view: viewFrame,
        playerVelocity: playerFrame.velocity,
        grounded: playerFrame.grounded,
        bobPhase: playerFrame.bobPhase,
        bobFade: playerFrame.bobFade,
        bobSin: playerFrame.bobSin,
        moveX: input.moveX,
        moveZ: input.moveZ,
        jumped: playerFrame.jumped,
        landingImpulse: playerFrame.landingImpulse,
        recoil: {
          active: false,
          progress: 0,
        },
      },
      this.weaponCycle.getPresentationOffset(this.weaponCycleOffset),
    );
    this.renderFrame(delta, viewFrame);

    this.stats.end();
  };

  private updateLightRigs(viewFrame: ViewFrameState) {
    this.playerLightRig.position.copy(viewFrame.origin);
    this.playerLightRig.quaternion.copy(viewFrame.quaternion);
    this.weaponLighting.object.position.copy(viewFrame.origin);
    this.weaponLighting.object.quaternion.copy(viewFrame.quaternion);
  }

  private renderFrame(delta: number, viewFrame: ViewFrameState) {
    if (this.postEffects === null) {
      this.renderer.render(this.scene, this.fpsCamera.camera);
      return;
    }

    this.postEffects.update({ camera: this.fpsCamera.camera, delta, view: viewFrame });
    this.postEffects.render();
  }

  private handleResize = () => {
    this.fpsCamera.resize(window.innerWidth, window.innerHeight);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.showViewportInfo();
  };

  private showViewportInfo() {
    this.viewportInfo.textContent = `${window.innerWidth} x ${window.innerHeight} (DPR: ${formatDpr(window.devicePixelRatio)})`;
    this.viewportInfo.classList.add('is-visible');

    window.clearTimeout(this.resizeInfoTimeout);
    this.resizeInfoTimeout = window.setTimeout(() => {
      this.viewportInfo.classList.remove('is-visible');
    }, VIEWPORT_INFO_HIDE_DELAY_MS);
  }

  private async loadWeapon() {
    try {
      await this.weapon.load();
      this.app.dataset.modelLoaded = 'true';
    } catch (error) {
      console.error('Failed to load weapon model:', error);
    }
  }

  private async loadLightingTheatreHelper() {
    if (!ENABLE_LIGHTING_THEATRE_HELPER) {
      return;
    }

    const { createLightingTheatreHelper } = await import('./point-light-theatre-helpers');

    if (this.isDisposed) {
      return;
    }

    this.lightingTheatreHelper = await createLightingTheatreHelper({
      characterLight: this.playerLight,
      directionalLight: this.sunLight,
      hemisphereLight: this.environmentLight,
      weaponLights: this.weaponLighting.getLights(),
    });
  }

  private async loadWeaponTheatreHelpers() {
    if (!ENABLE_WEAPON_THEATRE_HELPERS) {
      return;
    }

    const { createWeaponTheatreHelper } = await import('./weapon-theatre-helpers');
    this.weaponTheatreHelper = await createWeaponTheatreHelper({ weapon: this.weapon });
  }
}

function formatDpr(dpr: number) {
  return Number.isInteger(dpr) ? dpr.toFixed(0) : dpr.toFixed(2);
}
