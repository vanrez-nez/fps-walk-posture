import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type WeaponOptions = {
  targetSize?: number;
  url: string;
};

export class Weapon {
  readonly object = new THREE.Group();

  private readonly loader = new GLTFLoader();
  private readonly targetSize: number;
  private readonly url: string;

  constructor(options: WeaponOptions) {
    this.object.name = 'weapon';
    this.targetSize = options.targetSize ?? 4;
    this.url = options.url;
  }

  async load() {
    const gltf = await this.loader.loadAsync(this.url);
    const model = gltf.scene;

    model.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    this.centerOnGround(model);
    this.object.clear();
    this.object.add(model);
  }

  getCenter(target = new THREE.Vector3()) {
    return new THREE.Box3().setFromObject(this.object).getCenter(target);
  }

  private centerOnGround(model: THREE.Object3D) {
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxAxis = Math.max(size.x, size.y, size.z);
    const scale = maxAxis > 0 ? this.targetSize / maxAxis : 1;

    model.position.sub(center);
    model.scale.multiplyScalar(scale);

    const scaledBox = new THREE.Box3().setFromObject(model);
    model.position.y -= scaledBox.min.y;
  }
}

