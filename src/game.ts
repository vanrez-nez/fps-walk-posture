import * as THREE from 'three';
import { WebGPURenderer } from 'three/webgpu';
import Stats from 'three/examples/jsm/libs/stats.module.js';
import { FpsCamera } from './fps-camera';
import { InputController } from './input';
import { PlayerPhysics } from './player-physics';
import { ParticlesManager } from './particles-manager';
import { Skybox } from './skybox';
import { SoundManager } from './sound-manager';
import { ScrollSnapInput } from './scroll-snap-input';
import { Terrain } from './terrain';
import { Weapon } from './weapon';
import { BasicWeaponCycleController } from './weapon-cycle';
import { WeaponMechanicsController } from './weapon-mechanics';
import { WeaponLighting } from './weapon-lighting';
import { WeaponRecoilController } from './weapon-recoil';
import { DEFAULT_RENDER_LAYER, WEAPON_RENDER_LAYER } from './render-layers';
import { WEAPON_DEFINITIONS } from './weapons';
import type { LightingTheatreHelper } from './point-light-theatre-helpers';
import type { WeaponTheatreHelper } from './weapon-theatre-helpers';
import type { WeaponCycleOffset } from './weapon-cycle';
import type { WeaponMechanicEvent } from './weapon-mechanics';
import type { PlayerLightFireFlashConfig } from './weapons';
import type { PostEffectsOptions } from './post-effects';
import type { WeaponFireTrailConfig } from './trail-particles';
import type { ViewFrameState } from './fps-camera';

const ENABLE_LIGHTING_THEATRE_HELPER = false;
const ENABLE_WEAPON_THEATRE_HELPERS = false;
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
const CROSSHAIR_MECHANIC_FEEDBACK_MS = 140;
const CROSSHAIR_TRIGGER_FEEDBACK_MS = 90;
// Below this speed, fire trails can use the idle-only frame-delay visual mode.
const FIRE_TRAIL_MOVEMENT_SPEED_THRESHOLD = 0.05;
const VIEWPORT_INFO_HIDE_DELAY_MS = 3000;
const POST_EFFECTS_OPTIONS: PostEffectsOptions = {
  bloom: {
    enabled: true,
    radius: 0.25,
    smoothWidth: 0.01,
    strength: 0.45,
    threshold: 0.75,
  },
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

type PlayerLightFlashState = {
  flashColor: THREE.Color;
  flashDecay: number;
  flashDistance: number;
  remainingFrames: number;
  restoreColor: THREE.Color;
  restoreDecay: number;
  restoreDistance: number;
  restoreIntensity: number;
};

type PendingFireTrail = {
  config: WeaponFireTrailConfig;
  // Captured when the shot event fires so later weapon animation does not change the chosen trail mode.
  isPlayerMoving: boolean;
  target: THREE.Vector3;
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
  private readonly environmentLight = new THREE.HemisphereLight(
    GLOBAL_LIGHT_COLOR,
    GLOBAL_LIGHT_GROUND_COLOR,
    GLOBAL_LIGHT_INTENSITY,
  );
  private readonly fireTrailAimDirection = new THREE.Vector3();
  private readonly fireTrailRay = new THREE.Ray();
  private readonly fireTrailRayHit = {
    distance: 0,
    hit: false,
    normal: new THREE.Vector3(0, 1, 0),
    point: new THREE.Vector3(),
  };
  private readonly fireTrailSkyHit = {
    distance: 0,
    hit: false,
    normal: new THREE.Vector3(),
    point: new THREE.Vector3(),
  };
  private readonly fireTrailStart = new THREE.Vector3();
  private readonly playerLightRig = new THREE.Object3D();
  private readonly pendingFireTrailRequests: WeaponFireTrailConfig[] = [];
  private readonly pendingFireTrails: PendingFireTrail[] = [];
  private readonly particles = new ParticlesManager();
  private readonly renderer: WebGPURenderer;
  private readonly scene = new THREE.Scene();
  private readonly scrollSnapInput: ScrollSnapInput;
  private readonly soundManager: SoundManager;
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
  private readonly weapons = WEAPON_DEFINITIONS.map((definition) => new Weapon({
    ...definition.viewModel,
    renderLayer: WEAPON_RENDER_LAYER,
  }));
  private readonly weaponLighting = new WeaponLighting(
    WEAPON_DEFINITIONS[0].lights,
    WEAPON_DEFINITIONS[0].firePlanes,
  );
  private readonly weaponMechanics = WEAPON_DEFINITIONS.map((definition) => new WeaponMechanicsController(definition.mechanics));
  private readonly weaponRecoil = new WeaponRecoilController(WEAPON_DEFINITIONS[0].recoil);
  private readonly weaponScene = new THREE.Scene();
  private readonly weaponCycle = new BasicWeaponCycleController(WEAPON_DEFINITIONS.length);
  private readonly weaponCycleOffset: WeaponCycleOffset = {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };

  private frameId = 0;
  private activeWeaponSlot = -1;
  private isDisposed = false;
  private lastFrameTime = performance.now();
  private lightingTheatreHelper: LightingTheatreHelper | null = null;
  private playerLightFlash: PlayerLightFlashState | null = null;
  private postEffects: import('./post-effects').PostEffects | null = null;
  private crosshairFeedbackTimeout = 0;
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

    this.scrollSnapInput = new ScrollSnapInput({ host: this.app });
    this.fpsCamera = new FpsCamera();
    this.soundManager = new SoundManager({ listenerParent: this.fpsCamera.camera });
    this.inputController = new InputController(this.scrollSnapInput.element, this.scrollSnapInput, {
      onAttackPressed: this.handleImmediateAttackPressed,
      onAttackReleased: this.handleImmediateAttackReleased,
    });
    this.fpsCamera.camera.layers.set(DEFAULT_RENDER_LAYER);
    this.playerLight.position.copy(PLAYER_LIGHT_OFFSET);

    this.app.dataset.modelLoaded = 'false';
    this.app.dataset.audioLoaded = 'false';
    this.app.dataset.cameraMode = 'fps';

    this.addLighting();
    this.scene.add(this.fpsCamera.object);
    this.scene.add(this.soundManager.object);
    this.scene.add(this.skybox.object);
    this.scene.add(this.terrain.object);
    this.scene.add(this.particles.object);
    for (const weapon of this.weapons) {
      this.weaponScene.add(weapon.object);
    }
    this.setActiveWeaponSlot(0);

    window.addEventListener('resize', this.handleResize);

    void this.loadWeapons();
    void this.loadAudio();
    void this.loadLightingTheatreHelper();
    void this.loadWeaponTheatreHelpers();
    void this.startRenderer();
  }

  dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.resizeInfoTimeout);
    window.clearTimeout(this.crosshairFeedbackTimeout);
    window.removeEventListener('resize', this.handleResize);
    this.inputController.dispose();
    this.scrollSnapInput.dispose();
    this.fpsCamera.dispose();
    this.lightingTheatreHelper?.dispose();
    this.weaponTheatreHelper?.dispose();
    this.soundManager.dispose();
    this.particles.dispose();
    this.skybox.dispose();
    this.terrain.dispose();
    for (const weapon of this.weapons) {
      weapon.dispose();
    }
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
    this.weaponScene.add(this.weaponLighting.lightObject);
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

    if (input.weaponSelect.slot !== null) {
      this.weaponCycle.requestSelect(input.weaponSelect.slot - 1);
    } else if (input.weaponSelect.steps !== 0) {
      this.weaponCycle.requestStep(input.weaponSelect.steps);
    } else if (input.weaponSelect.next) {
      this.weaponCycle.requestNext();
    } else if (input.weaponSelect.previous) {
      this.weaponCycle.requestPrevious();
    }

    this.weaponCycle.update(delta);
    const cycleState = this.weaponCycle.getState();

    if (cycleState.currentSlot !== this.activeWeaponSlot) {
      this.setActiveWeaponSlot(cycleState.currentSlot);
    }

    const aimRecoilFrame = this.weaponRecoil.update(delta);
    this.fpsCamera.setRecoilAngles(aimRecoilFrame.cameraRotation);
    const aimViewFrame = this.fpsCamera.updateView(0, playerFrame);

    this.handleWeaponMechanicEvents(this.activeWeaponMechanics.update(delta, input.attackHeld));
    this.resolvePendingFireTrailTargets(
      aimViewFrame,
      playerFrame.horizontalSpeed > FIRE_TRAIL_MOVEMENT_SPEED_THRESHOLD,
    );
    const recoilFrame = this.weaponRecoil.getFrame();
    this.fpsCamera.setRecoilAngles(recoilFrame.cameraRotation);
    const viewFrame = this.fpsCamera.updateView(0, playerFrame);
    this.skybox.update(viewFrame.origin);
    this.updateLightRigs(viewFrame);

    this.soundManager.updateFootsteps(playerFrame, {
      bobFrequencyScale: this.activeWeapon.getBobFrequencyScale(),
    });

    this.activeWeapon.update(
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
        recoil: recoilFrame,
      },
      this.weaponCycle.getPresentationOffset(this.weaponCycleOffset),
    );
    this.emitPendingFireTrails();
    this.particles.update(delta);
    this.renderFrame(delta, viewFrame);
    this.weaponLighting.updateFrame();
    this.updatePlayerLightFlashFrame();

    this.stats.end();
  };

  private updateLightRigs(viewFrame: ViewFrameState) {
    this.playerLightRig.position.copy(viewFrame.origin);
    this.playerLightRig.quaternion.copy(viewFrame.quaternion);
    this.weaponLighting.lightObject.position.copy(viewFrame.origin);
    this.weaponLighting.lightObject.quaternion.copy(viewFrame.quaternion);
    this.weaponLighting.lightObject.scale.setScalar(1);
  }

  private renderFrame(delta: number, viewFrame: ViewFrameState) {
    if (this.postEffects === null || !this.postEffects.hasEnabledEffects) {
      this.renderScenesDirect();
      return;
    }

    const isPostActive = this.postEffects.update({ camera: this.fpsCamera.camera, delta, view: viewFrame });

    if (!isPostActive) {
      this.renderScenesDirect();
      return;
    }

    this.postEffects.render();
  }

  private renderScenesDirect() {
    const camera = this.fpsCamera.camera;
    const originalAutoClear = this.renderer.autoClear;
    const originalLayerMask = camera.layers.mask;

    this.renderer.autoClear = true;
    camera.layers.set(DEFAULT_RENDER_LAYER);
    this.renderer.render(this.scene, camera);

    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    camera.layers.set(WEAPON_RENDER_LAYER);
    this.renderer.render(this.weaponScene, camera);

    camera.layers.mask = originalLayerMask;
    this.renderer.autoClear = originalAutoClear;
  }

  private handleResize = () => {
    this.fpsCamera.resize(window.innerWidth, window.innerHeight);
    this.particles.resize(window.innerWidth, window.innerHeight);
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

  private async loadWeapons() {
    try {
      await Promise.all(this.weapons.map((weapon) => weapon.load()));
      this.attachWeaponEffectsToActiveWeapon();
      this.app.dataset.modelLoaded = 'true';
    } catch (error) {
      console.error('Failed to load weapon model:', error);
    }
  }

  private async loadAudio() {
    try {
      await Promise.all([
        this.soundManager.loadSteps(),
        this.soundManager.loadWeaponEffects(),
      ]);
      this.app.dataset.audioLoaded = 'true';
    } catch (error) {
      console.error('Failed to load sounds:', error);
    }
  }

  private get activeWeapon() {
    return this.weapons[Math.max(this.activeWeaponSlot, 0)];
  }

  private get activeWeaponMechanics() {
    return this.weaponMechanics[Math.max(this.activeWeaponSlot, 0)];
  }

  private get activeWeaponDefinition() {
    return WEAPON_DEFINITIONS[Math.max(this.activeWeaponSlot, 0)];
  }

  private setActiveWeaponSlot(slot: number) {
    const nextSlot = THREE.MathUtils.clamp(Math.trunc(slot), 0, this.weapons.length - 1);

    if (nextSlot === this.activeWeaponSlot) {
      return;
    }

    this.activeWeaponSlot = nextSlot;

    for (let index = 0; index < this.weapons.length; index += 1) {
      this.weapons[index].object.visible = index === this.activeWeaponSlot;
    }

    const definition = this.activeWeaponDefinition;
    this.weaponLighting.setLights(definition.lights);
    this.weaponLighting.setFirePlanes(definition.firePlanes ?? []);
    this.weaponRecoil.setConfig(definition.recoil);
    this.weaponRecoil.reset();
    this.fpsCamera.setRecoilAngles(this.weaponRecoil.update(0).cameraRotation);
    this.attachWeaponEffectsToActiveWeapon();
    this.app.dataset.weaponId = definition.id;
    this.app.dataset.weaponName = definition.name;
    this.updateWeaponMechanicsDataset();
  }

  private attachWeaponEffectsToActiveWeapon() {
    this.weaponLighting.object.position.set(0, 0, 0);
    this.weaponLighting.object.quaternion.identity();
    this.weaponLighting.object.scale.setScalar(1);
    this.activeWeapon.object.add(this.weaponLighting.object);
  }

  private handleWeaponMechanicEvents(events: WeaponMechanicEvent[]) {
    this.updateWeaponMechanicsDataset();

    if (events.length === 0) {
      return;
    }

    for (const event of events) {
      this.soundManager.playWeaponMechanicEvent(event);

      if (event.type === 'weapon:round-fired') {
        this.weaponLighting.flash(this.activeWeaponDefinition.fireLightFlash ?? []);
        this.weaponRecoil.fire();
        this.queueFireTrailRequest();
        this.flashPlayerLightOnFire(this.activeWeaponDefinition.playerLightFireFlash);
      }
    }

    this.flashCrosshair('mechanic');

    const latestEvent = events[events.length - 1];

    this.app.dataset.weaponMechanicEvent = latestEvent.type;
    this.app.dataset.weaponShotSequence = String(latestEvent.shotSequence);
  }

  private queueFireTrailRequest() {
    const config = this.activeWeaponDefinition.fireTrail;

    if (config === undefined || config.enabled === false) {
      return;
    }

    this.pendingFireTrailRequests.push(config);
  }

  private resolvePendingFireTrailTargets(aimViewFrame: ViewFrameState, isPlayerMoving: boolean) {
    if (this.pendingFireTrailRequests.length === 0) {
      return;
    }

    this.getAimDirection(aimViewFrame, this.fireTrailAimDirection);
    this.fireTrailRay.set(aimViewFrame.origin, this.fireTrailAimDirection);
    this.terrain.raycast(this.fireTrailRay, this.fireTrailRayHit);

    if (!this.fireTrailRayHit.hit) {
      this.skybox.raycast(this.fireTrailRay, this.fireTrailSkyHit, aimViewFrame.origin);
    }

    for (const config of this.pendingFireTrailRequests) {
      this.pendingFireTrails.push({
        config,
        isPlayerMoving,
        target: (this.fireTrailRayHit.hit ? this.fireTrailRayHit.point : this.fireTrailSkyHit.point).clone(),
      });
    }

    this.pendingFireTrailRequests.length = 0;
  }

  private emitPendingFireTrails() {
    if (this.pendingFireTrails.length === 0) {
      return;
    }

    for (const pending of this.pendingFireTrails) {
      this.weaponLighting.getFireOrigin(this.fireTrailStart, pending.config.firePlaneName);
      // The frame-delay trail mode looks good while idle but makes the muzzle start appear dragged while walking.
      // Moving shots intentionally fall back to distance-based trails for a stable world-space origin.
      const trailConfig = pending.isPlayerMoving
        ? { ...pending.config, catchupDelayFrames: 0 }
        : pending.config;
      console.log('[fire-trail] emit', {
        moving: pending.isPlayerMoving,
        source: vectorToLog(this.fireTrailStart),
        target: vectorToLog(pending.target),
      });
      this.particles.emitTrail({
        config: trailConfig,
        end: pending.target,
        start: this.fireTrailStart,
      });
    }

    this.pendingFireTrails.length = 0;
  }

  private getAimDirection(viewFrame: ViewFrameState, target: THREE.Vector3) {
    return target
      .set(0, 0, -1)
      .applyQuaternion(viewFrame.quaternion)
      .normalize();
  }

  private updateWeaponMechanicsDataset() {
    const state = this.activeWeaponMechanics.getState();

    this.app.dataset.weaponFireMode = state.fireSelectorMode;
    this.app.dataset.weaponFireModeName = state.fireSelectorName;
    this.app.dataset.weaponMagazineRounds = String(state.magazineRounds);
    this.app.dataset.weaponMagazineCapacity = String(state.magazineCapacity);
    this.app.dataset.weaponReserveRounds = String(state.reserveRounds);
    this.app.dataset.weaponReloading = String(state.isReloading);
  }

  private handleImmediateAttackPressed = () => {
    this.flashCrosshair('trigger');
    this.handleWeaponMechanicEvents(this.activeWeaponMechanics.update(0, true));
  };

  private handleImmediateAttackReleased = () => {
    this.handleWeaponMechanicEvents(this.activeWeaponMechanics.update(0, false));
  };

  private flashPlayerLightOnFire(config: PlayerLightFireFlashConfig | undefined) {
    if (config === undefined) {
      return;
    }

    const restoreColor = this.playerLightFlash?.restoreColor.clone() ?? this.playerLight.color.clone();
    const restoreDecay = this.playerLightFlash?.restoreDecay ?? this.playerLight.decay;
    const restoreDistance = this.playerLightFlash?.restoreDistance ?? this.playerLight.distance;
    const restoreIntensity = this.playerLightFlash?.restoreIntensity ?? this.playerLight.intensity;
    const flashColor = new THREE.Color(config.color);
    const flashDecay = Math.max(0, config.decay);
    const flashDistance = Math.max(0, config.distance);

    this.playerLight.color.copy(flashColor);
    this.playerLight.decay = flashDecay;
    this.playerLight.distance = flashDistance;
    this.playerLight.intensity = Math.max(
      0,
      config.intensity + randomCentered(config.intensityVariance ?? 0),
    );
    this.playerLightFlash = {
      flashColor,
      flashDecay,
      flashDistance,
      remainingFrames: Math.max(1, Math.ceil(config.durationFrames)),
      restoreColor,
      restoreDecay,
      restoreDistance,
      restoreIntensity,
    };
  }

  private updatePlayerLightFlashFrame() {
    if (this.playerLightFlash === null) {
      return;
    }

    this.playerLight.color.copy(this.playerLightFlash.flashColor);
    this.playerLight.decay = this.playerLightFlash.flashDecay;
    this.playerLight.distance = this.playerLightFlash.flashDistance;
    this.playerLightFlash.remainingFrames -= 1;

    if (this.playerLightFlash.remainingFrames > 0) {
      return;
    }

    this.playerLight.color.copy(this.playerLightFlash.restoreColor);
    this.playerLight.decay = this.playerLightFlash.restoreDecay;
    this.playerLight.distance = this.playerLightFlash.restoreDistance;
    this.playerLight.intensity = this.playerLightFlash.restoreIntensity;
    this.playerLightFlash = null;
  }

  private flashCrosshair(state: 'mechanic' | 'trigger') {
    window.clearTimeout(this.crosshairFeedbackTimeout);
    this.app.dataset.crosshairFeedback = state;
    this.crosshairFeedbackTimeout = window.setTimeout(() => {
      if (this.app.dataset.crosshairFeedback === state) {
        delete this.app.dataset.crosshairFeedback;
      }
    }, state === 'mechanic' ? CROSSHAIR_MECHANIC_FEEDBACK_MS : CROSSHAIR_TRIGGER_FEEDBACK_MS);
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
      weaponFirePlanes: this.weaponLighting.getFirePlaneMeshes(),
      weaponLights: this.weaponLighting.getLights(),
    });
  }

  private async loadWeaponTheatreHelpers() {
    if (!ENABLE_WEAPON_THEATRE_HELPERS) {
      return;
    }

    const { createWeaponTheatreHelper } = await import('./weapon-theatre-helpers');
    this.weaponTheatreHelper = await createWeaponTheatreHelper({ weapon: this.activeWeapon });
  }
}

function formatDpr(dpr: number) {
  return Number.isInteger(dpr) ? dpr.toFixed(0) : dpr.toFixed(2);
}

function randomCentered(maxOffset: number) {
  return (Math.random() * 2 - 1) * Math.max(maxOffset, 0);
}

function vectorToLog(vector: THREE.Vector3) {
  return {
    x: Number(vector.x.toFixed(4)),
    y: Number(vector.y.toFixed(4)),
    z: Number(vector.z.toFixed(4)),
  };
}
