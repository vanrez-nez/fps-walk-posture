import * as THREE from 'three';
import Stats from 'three/examples/jsm/libs/stats.module.js';
import { FpsCamera } from './fps-camera';
import { Terrain } from './terrain';
import { Weapon } from './weapon';

const MODEL_URL = '/assets/models/ar23_liberator_helldivers_2/scene.gltf';

export class Game {
  private readonly fpsCamera: FpsCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly stats = new Stats();
  private readonly terrain = new Terrain();
  private readonly weapon = new Weapon({ url: MODEL_URL, targetSize: 4 });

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

    this.fpsCamera = new FpsCamera({ domElement: this.renderer.domElement });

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

    this.fpsCamera.update(delta);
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
      this.fpsCamera.lookAt(this.weapon.getCenter());
      this.app.dataset.modelLoaded = 'true';
    } catch (error) {
      console.error('Failed to load weapon model:', error);
    }
  }
}
