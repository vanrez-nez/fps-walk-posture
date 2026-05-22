import * as THREE from 'three';
import Stats from 'three/examples/jsm/libs/stats.module.js';
import { FpsCamera } from './fps-camera';
import { InputController } from './input';
import { PlayerPhysics } from './player-physics';
import { Terrain } from './terrain';
import { Weapon } from './weapon';
import { BasicWeaponCycleController } from './weapon-cycle';
import type { WeaponCycleOffset } from './weapon-cycle';

const MODEL_URL = '/assets/models/ar23_liberator_helldivers_2/scene.gltf';

export class Game {
  private readonly fpsCamera: FpsCamera;
  private readonly inputController: InputController;
  private readonly playerPhysics = new PlayerPhysics();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly stats = new Stats();
  private readonly terrain = new Terrain();
  private readonly weapon = new Weapon({ url: MODEL_URL });
  private readonly weaponCycle = new BasicWeaponCycleController();
  private readonly weaponLookDelta = new THREE.Vector2();
  private readonly weaponCycleOffset: WeaponCycleOffset = {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };

  private frameId = 0;
  private lastFrameTime = performance.now();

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

    this.inputController = new InputController(this.renderer.domElement);
    this.fpsCamera = new FpsCamera();

    this.app.dataset.modelLoaded = 'false';
    this.app.dataset.cameraMode = 'fps';

    this.addLighting();
    this.scene.add(this.fpsCamera.object);
    this.scene.add(this.terrain.object);
    this.scene.add(this.weapon.object);

    window.addEventListener('resize', this.handleResize);

    void this.loadWeapon();
    this.animate();
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.inputController.dispose();
    this.fpsCamera.dispose();
    this.stats.dom.remove();
    this.renderer.dispose();
  }

  private addLighting() {
    const hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0x4c5047, 2.8);
    this.scene.add(hemiLight);

    const sun = new THREE.DirectionalLight(0xffffff, 3.5);
    sun.position.set(5, 8, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -10;
    sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10;
    sun.shadow.camera.bottom = -10;
    this.scene.add(sun);
  }

  private animate = () => {
    this.frameId = requestAnimationFrame(this.animate);
    this.stats.begin();

    const now = performance.now();
    const delta = Math.min((now - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = now;

    const input = this.inputController.sampleFrame();
    const playerFrame = this.playerPhysics.update(delta, input, this.terrain, this.fpsCamera.yaw);
    const viewFrame = this.fpsCamera.update(delta, input, playerFrame);

    if (input.weaponSelect.slot !== null) {
      this.weaponCycle.requestSelect(input.weaponSelect.slot - 1);
    } else if (input.weaponSelect.next) {
      this.weaponCycle.requestNext();
    } else if (input.weaponSelect.previous) {
      this.weaponCycle.requestPrevious();
    }

    this.weaponCycle.update(delta);
    this.weaponLookDelta.set(input.lookX, input.lookY);
    this.weapon.update(
      delta,
      {
        view: viewFrame,
        playerVelocity: playerFrame.velocity,
        playerAcceleration: playerFrame.acceleration,
        bobPhase: playerFrame.bobPhase,
        bobSin: playerFrame.bobSin,
        lookDelta: this.weaponLookDelta,
        landingImpulse: playerFrame.landingImpulse,
        recoil: {
          active: false,
          progress: 0,
        },
      },
      this.weaponCycle.getPresentationOffset(this.weaponCycleOffset),
    );
    this.renderer.render(this.scene, this.fpsCamera.camera);
    this.stats.end();
  };

  private handleResize = () => {
    this.fpsCamera.resize(window.innerWidth, window.innerHeight);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private async loadWeapon() {
    try {
      await this.weapon.load();
      this.app.dataset.modelLoaded = 'true';
    } catch (error) {
      console.error('Failed to load weapon model:', error);
    }
  }
}
