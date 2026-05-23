import * as THREE from 'three';
import Stats from 'three/examples/jsm/libs/stats.module.js';
import { FpsCamera } from './fps-camera';
import { InputController } from './input';
import { PlayerPhysics } from './player-physics';
import { Skybox } from './skybox';
import { Terrain } from './terrain';
import { Weapon } from './weapon';
import { BasicWeaponCycleController } from './weapon-cycle';
import type { ViewFrameState } from './fps-camera';
import type { InputSnapshot } from './input';
import type { PlayerFrameState } from './player-physics';
import type { WeaponTheatreHelper } from './weapon-theatre-helpers';
import type { WeaponCycleOffset } from './weapon-cycle';

const ENABLE_MOUSE_DEBUG_LOGS = true;
const ENABLE_WEAPON_THEATRE_HELPERS = true;
const MOUSE_DEBUG_STOP_DELAY_MS = 120;
const MODEL_URL = '/assets/models/ar23_liberator_helldivers_2/scene.gltf';
const MODEL_BASE_OFFSET = new THREE.Vector3(0.08, -0.12, -0.13);
const MODEL_BASE_ROTATION = new THREE.Euler(0, -Math.PI / 2, 0, 'YXZ');
const MODEL_BASE_SCALE = 1;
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
const TERRAIN_GRID_SIZE = 5;
const TERRAIN_MAP_URL = '/assets/textures/terrain/granite/diffuse.jpg';
const TERRAIN_METALNESS = 0.25;
const TERRAIN_NORMAL_MAP_URL = '/assets/textures/terrain/granite/normal.jpg';
const TERRAIN_NORMAL_STRENGTH = 2;
const TERRAIN_ROUGHNESS = 0.7;
const TERRAIN_TEXTURE_WORLD_SIZE = 20;
const TERRAIN_TILE_SIZE = 100;
const VIEWPORT_INFO_HIDE_DELAY_MS = 3000;

type MouseDebugSample = {
  cameraQw: number;
  cameraQx: number;
  cameraQy: number;
  cameraQz: number;
  deltaMs: number;
  elapsedMs: number;
  horizontalSpeed: number;
  lookX: number;
  lookY: number;
  moveX: number;
  moveZ: number;
  pitchDeg: number;
  timeMs: number;
  viewBobXDeg: number;
  viewBobYDeg: number;
  viewBobZDeg: number;
  weaponLocalX: number;
  weaponLocalY: number;
  weaponLocalZ: number;
  weaponMoveLagX: number;
  weaponMoveLagY: number;
  weaponMoveLagZ: number;
  weaponQw: number;
  weaponQx: number;
  weaponQy: number;
  weaponQz: number;
  weaponRawTurnLagXDeg: number;
  weaponRawTurnLagYDeg: number;
  weaponRawTurnLagZDeg: number;
  weaponTurnLagLimitDeg: number;
  weaponTurnLagXDeg: number;
  weaponTurnLagYDeg: number;
  weaponTurnLagZDeg: number;
  yawDeg: number;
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
  private readonly renderer: THREE.WebGLRenderer;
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
  });
  private readonly weaponCycle = new BasicWeaponCycleController();
  private readonly weaponCycleOffset: WeaponCycleOffset = {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };

  private frameId = 0;
  private lastFrameTime = performance.now();
  private mouseDebugBurstStartTime = Number.NEGATIVE_INFINITY;
  private mouseDebugLastMovementTime = Number.NEGATIVE_INFINITY;
  private readonly mouseDebugSamples: MouseDebugSample[] = [];
  private resizeInfoTimeout = 0;
  private readonly viewportInfo = document.createElement('div');
  private weaponTheatreHelper: WeaponTheatreHelper | null = null;

  constructor(private readonly app: HTMLDivElement) {
    this.scene.background = new THREE.Color(0xaeb7bd);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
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
    this.logMouseDebugStartup();

    this.addLighting();
    this.scene.add(this.fpsCamera.object);
    this.scene.add(this.skybox.object);
    this.scene.add(this.terrain.object);
    this.scene.add(this.weapon.object);

    window.addEventListener('resize', this.handleResize);

    void this.loadWeapon();
    void this.loadWeaponTheatreHelpers();
    this.animate();
  }

  dispose() {
    this.flushMouseDebugSamples(performance.now());
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.resizeInfoTimeout);
    window.removeEventListener('resize', this.handleResize);
    this.inputController.dispose();
    this.fpsCamera.dispose();
    this.weaponTheatreHelper?.dispose();
    this.skybox.dispose();
    this.terrain.dispose();
    this.stats.dom.remove();
    this.viewportInfo.remove();
    this.renderer.dispose();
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
        bobPhase: playerFrame.bobPhase,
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
    this.logMouseDebugFrame(now, delta, input, playerFrame, viewFrame);
    this.renderer.render(this.scene, this.fpsCamera.camera);
    this.stats.end();
  };

  private logMouseDebugFrame(
    now: number,
    delta: number,
    input: InputSnapshot,
    playerFrame: PlayerFrameState,
    viewFrame: ViewFrameState,
  ) {
    if (!ENABLE_MOUSE_DEBUG_LOGS) {
      return;
    }

    const hasMouseMovement = input.lookX !== 0 || input.lookY !== 0;

    if (hasMouseMovement) {
      this.captureMouseDebugSample(now, delta, input, playerFrame, viewFrame);
      return;
    }

    if (
      this.mouseDebugSamples.length > 0 &&
      now - this.mouseDebugLastMovementTime >= MOUSE_DEBUG_STOP_DELAY_MS
    ) {
      this.flushMouseDebugSamples(now);
    }
  }

  private captureMouseDebugSample(
    now: number,
    delta: number,
    input: InputSnapshot,
    playerFrame: PlayerFrameState,
    viewFrame: ViewFrameState,
  ) {
    if (this.mouseDebugSamples.length === 0) {
      this.mouseDebugBurstStartTime = now;
    }

    this.mouseDebugLastMovementTime = now;
    const weaponDebug = this.weapon.getDebugState();

    this.mouseDebugSamples.push({
      cameraQw: roundDebugNumber(viewFrame.quaternion.w),
      cameraQx: roundDebugNumber(viewFrame.quaternion.x),
      cameraQy: roundDebugNumber(viewFrame.quaternion.y),
      cameraQz: roundDebugNumber(viewFrame.quaternion.z),
      deltaMs: roundDebugNumber(delta * 1000),
      elapsedMs: roundDebugNumber(now - this.mouseDebugBurstStartTime),
      horizontalSpeed: roundDebugNumber(playerFrame.horizontalSpeed),
      lookX: roundDebugNumber(input.lookX),
      lookY: roundDebugNumber(input.lookY),
      moveX: input.moveX,
      moveZ: input.moveZ,
      pitchDeg: roundDebugNumber(THREE.MathUtils.radToDeg(viewFrame.pitch)),
      timeMs: Math.round(now),
      viewBobXDeg: roundDebugNumber(THREE.MathUtils.radToDeg(viewFrame.viewBobAngles.x)),
      viewBobYDeg: roundDebugNumber(THREE.MathUtils.radToDeg(viewFrame.viewBobAngles.y)),
      viewBobZDeg: roundDebugNumber(THREE.MathUtils.radToDeg(viewFrame.viewBobAngles.z)),
      weaponLocalX: roundDebugNumber(weaponDebug.localOffset.x),
      weaponLocalY: roundDebugNumber(weaponDebug.localOffset.y),
      weaponLocalZ: roundDebugNumber(weaponDebug.localOffset.z),
      weaponMoveLagX: roundDebugNumber(weaponDebug.movementLag.x),
      weaponMoveLagY: roundDebugNumber(weaponDebug.movementLag.y),
      weaponMoveLagZ: roundDebugNumber(weaponDebug.movementLag.z),
      weaponQw: roundDebugNumber(weaponDebug.objectQuaternion.w),
      weaponQx: roundDebugNumber(weaponDebug.objectQuaternion.x),
      weaponQy: roundDebugNumber(weaponDebug.objectQuaternion.y),
      weaponQz: roundDebugNumber(weaponDebug.objectQuaternion.z),
      weaponRawTurnLagXDeg: roundDebugNumber(THREE.MathUtils.radToDeg(weaponDebug.rawTurnLagEuler.x)),
      weaponRawTurnLagYDeg: roundDebugNumber(THREE.MathUtils.radToDeg(weaponDebug.rawTurnLagEuler.y)),
      weaponRawTurnLagZDeg: roundDebugNumber(THREE.MathUtils.radToDeg(weaponDebug.rawTurnLagEuler.z)),
      weaponTurnLagLimitDeg: roundDebugNumber(weaponDebug.turnLagLimitDegrees),
      weaponTurnLagXDeg: roundDebugNumber(THREE.MathUtils.radToDeg(weaponDebug.turnLagEuler.x)),
      weaponTurnLagYDeg: roundDebugNumber(THREE.MathUtils.radToDeg(weaponDebug.turnLagEuler.y)),
      weaponTurnLagZDeg: roundDebugNumber(THREE.MathUtils.radToDeg(weaponDebug.turnLagEuler.z)),
      yawDeg: roundDebugNumber(THREE.MathUtils.radToDeg(viewFrame.yaw)),
    });
  }

  private flushMouseDebugSamples(now: number) {
    if (this.mouseDebugSamples.length === 0) {
      return;
    }

    const samples = this.mouseDebugSamples.splice(0);
    const firstSample = samples[0];
    const lastSample = samples[samples.length - 1];
    const totalLookX = samples.reduce((total, sample) => total + sample.lookX, 0);
    const totalLookY = samples.reduce((total, sample) => total + sample.lookY, 0);
    const totalAbsLookX = samples.reduce((total, sample) => total + Math.abs(sample.lookX), 0);
    const totalAbsLookY = samples.reduce((total, sample) => total + Math.abs(sample.lookY), 0);
    const summary = {
      durationMs: roundDebugNumber(lastSample.timeMs - firstSample.timeMs),
      frames: samples.length,
      pitchDeltaDeg: shortestAngleDeltaDeg(firstSample.pitchDeg, lastSample.pitchDeg),
      quietMs: roundDebugNumber(now - this.mouseDebugLastMovementTime),
      totalAbsLookX: roundDebugNumber(totalAbsLookX),
      totalAbsLookY: roundDebugNumber(totalAbsLookY),
      totalLookX: roundDebugNumber(totalLookX),
      totalLookY: roundDebugNumber(totalLookY),
      yawDeltaDeg: shortestAngleDeltaDeg(firstSample.yawDeg, lastSample.yawDeg),
    };

    console.warn('[mouse-debug] burst', {
      samples,
      summary,
    });
  }

  private logMouseDebugStartup() {
    if (!ENABLE_MOUSE_DEBUG_LOGS) {
      return;
    }

    console.warn('[mouse-debug] enabled', {
      mode: 'buffer frames with non-zero lookX/lookY and emit one burst when mouse stops',
      stopDelayMs: MOUSE_DEBUG_STOP_DELAY_MS,
    });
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

function shortestAngleDeltaDeg(startDeg: number, endDeg: number) {
  return roundDebugNumber((((endDeg - startDeg + 180) % 360) + 360) % 360 - 180);
}

function roundDebugNumber(value: number) {
  return Math.round(value * 10000) / 10000;
}
