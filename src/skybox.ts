import * as THREE from 'three';

const DEFAULT_FALLBACK_COLOR = 0xaeb7bd;
const DEFAULT_RADIUS = 2400;
const DEFAULT_WIDTH_SEGMENTS = 48;
const DEFAULT_HEIGHT_SEGMENTS = 24;

export type SkyboxOptions = {
  fallbackColor?: THREE.ColorRepresentation;
  radius?: number;
  textureUrl: string;
};

export type SkyboxRayHit = {
  distance: number;
  hit: boolean;
  normal: THREE.Vector3;
  point: THREE.Vector3;
};

export class Skybox {
  readonly object: THREE.Mesh;

  private readonly geometry: THREE.SphereGeometry;
  private readonly loader = new THREE.TextureLoader();
  private readonly material: THREE.MeshBasicMaterial;
  private readonly radius: number;
  private readonly raycastSphere = new THREE.Sphere();
  private texture: THREE.Texture | null = null;

  constructor(options: SkyboxOptions) {
    const radius = options.radius ?? DEFAULT_RADIUS;

    this.radius = radius;
    this.geometry = new THREE.SphereGeometry(radius, DEFAULT_WIDTH_SEGMENTS, DEFAULT_HEIGHT_SEGMENTS);
    this.material = new THREE.MeshBasicMaterial({
      color: options.fallbackColor ?? DEFAULT_FALLBACK_COLOR,
      depthWrite: false,
      side: THREE.BackSide,
    });

    this.object = new THREE.Mesh(this.geometry, this.material);
    this.object.name = 'skybox';
    this.object.frustumCulled = false;
    this.object.renderOrder = -1000;

    this.loadTexture(options.textureUrl);
  }

  dispose() {
    this.texture?.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }

  update(center: THREE.Vector3) {
    this.object.position.copy(center);
  }

  raycast(ray: THREE.Ray, target = createSkyboxRayHit(), center = this.object.position): SkyboxRayHit {
    this.raycastSphere.center.copy(center);
    this.raycastSphere.radius = this.radius;

    const point = ray.intersectSphere(this.raycastSphere, target.point);

    if (point === null) {
      target.distance = 0;
      target.hit = false;
      target.normal.set(0, 0, 0);

      return target;
    }

    target.distance = ray.origin.distanceTo(point);
    target.hit = true;
    target.normal.copy(point).sub(center).normalize();

    return target;
  }

  private loadTexture(textureUrl: string) {
    this.loader.load(
      textureUrl,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        this.texture?.dispose();
        this.texture = texture;
        this.material.map = texture;
        this.material.needsUpdate = true;
      },
      undefined,
      () => {
        console.warn(`Skybox texture failed to load: ${textureUrl}`);
      },
    );
  }
}

function createSkyboxRayHit(): SkyboxRayHit {
  return {
    distance: 0,
    hit: false,
    normal: new THREE.Vector3(),
    point: new THREE.Vector3(),
  };
}
