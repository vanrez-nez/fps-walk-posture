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
import type { PointLightTheatreHelper } from './point-light-theatre-helpers';
import type { WeaponTheatreHelper } from './weapon-theatre-helpers';
import type { WeaponCycleOffset } from './weapon-cycle';
import type { PostEffectsOptions } from './post-effects';

const ENABLE_POINT_LIGHT_THEATRE_HELPER = true;
const ENABLE_WEAPON_THEATRE_HELPERS = false;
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
const GLOBAL_LIGHT_INTENSITY = 0.1;
const PLAYER_LIGHT_COLOR = 0xf1f7ff;
const PLAYER_LIGHT_DECAY = 1.4;
const PLAYER_LIGHT_DISTANCE = 100;
const PLAYER_LIGHT_INTENSITY = 2;
const PLAYER_LIGHT_OFFSET = new THREE.Vector3(0, 0.15, 0.2);
const SUN_LIGHT_COLOR = 0xffffff;
const SUN_LIGHT_INTENSITY = 0.2;
const SUN_LIGHT_POSITION = new THREE.Vector3(5, 8, 4);
const SKYBOX_FALLBACK_COLOR = 0xaeb7bd;
const SKYBOX_RADIUS = 2400;
const SKYBOX_TEXTURE_URL = '/assets/textures/sky/snow_field_2_puresky_4k.jpg';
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
  private readonly renderer: WebGPURenderer;
  private readonly scene = new THREE.Scene();
  private readonly skybox = new Skybox({
    fallbackColor: SKYBOX_FALLBACK_COLOR,
    radius: SKYBOX_RADIUS,
    textureUrl: SKYBOX_TEXTURE_URL,
  });
  private readonly stats = new Stats();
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
  });
  private readonly weaponCycle = new BasicWeaponCycleController();
  private readonly weaponCycleOffset: WeaponCycleOffset = {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };

  private frameId = 0;
  private isDisposed = false;
  private lastFrameTime = performance.now();
  private pointLightTheatreHelper: PointLightTheatreHelper | null = null;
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
    this.renderer.shadowMap.enabled = true;
    this.app.appendChild(this.renderer.domElement);

    this.stats.showPanel(0);
    this.stats.dom.style.cursor = 'none';
    this.app.appendChild(this.stats.dom);

    this.viewportInfo.className = 'viewport-info';
    this.app.appendChild(this.viewportInfo);

    this.inputController = new InputController(this.renderer.domElement);
    this.fpsCamera = new FpsCamera();
    this.playerLight.position.copy(PLAYER_LIGHT_OFFSET);

    this.app.dataset.modelLoaded = 'false';
    this.app.dataset.cameraMode = 'fps';

    this.addLighting();
    this.scene.add(this.fpsCamera.object);
    this.scene.add(this.skybox.object);
    this.scene.add(this.terrain.object);
    this.scene.add(this.weapon.object);

    window.addEventListener('resize', this.handleResize);

    void this.loadWeapon();
    void this.loadPointLightTheatreHelper();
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
    this.pointLightTheatreHelper?.dispose();
    this.weaponTheatreHelper?.dispose();
    this.skybox.dispose();
    this.terrain.dispose();
    this.weapon.dispose();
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
    if (!hasEnabledPostEffects(POST_EFFECTS_OPTIONS)) {
      return;
    }

    const { PostEffects } = await import('./post-effects');

    if (this.isDisposed) {
      return;
    }

    this.postEffects = new PostEffects(
      this.renderer,
      this.scene,
      this.fpsCamera.camera,
      POST_EFFECTS_OPTIONS,
    );
  }

  private addLighting() {
    const hemiLight = new THREE.HemisphereLight(
      GLOBAL_LIGHT_COLOR,
      GLOBAL_LIGHT_GROUND_COLOR,
      GLOBAL_LIGHT_INTENSITY,
    );
    this.scene.add(hemiLight);

    const sun = new THREE.DirectionalLight(SUN_LIGHT_COLOR, SUN_LIGHT_INTENSITY);
    sun.position.copy(SUN_LIGHT_POSITION);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    this.scene.add(sun);

    this.fpsCamera.object.add(this.playerLight);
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
    if (this.postEffects?.hasEnabledEffects === true && this.postEffects.update({ camera: this.fpsCamera.camera, delta, view: viewFrame })) {
      this.postEffects.render();
    } else {
      this.renderer.render(this.scene, this.fpsCamera.camera);
    }

    this.stats.end();
  };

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

  private async loadPointLightTheatreHelper() {
    if (!ENABLE_POINT_LIGHT_THEATRE_HELPER) {
      return;
    }

    const { createPointLightTheatreHelper } = await import('./point-light-theatre-helpers');

    if (this.isDisposed) {
      return;
    }

    this.pointLightTheatreHelper = await createPointLightTheatreHelper({ light: this.playerLight });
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

function hasEnabledPostEffects(options: PostEffectsOptions) {
  return options.turnBlur?.enabled === true;
}
