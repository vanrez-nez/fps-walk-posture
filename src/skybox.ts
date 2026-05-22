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

export class Skybox {
  readonly object: THREE.Mesh;

  private readonly geometry: THREE.SphereGeometry;
  private readonly loader = new THREE.TextureLoader();
  private readonly material: THREE.MeshBasicMaterial;
  private texture: THREE.Texture | null = null;

  constructor(options: SkyboxOptions) {
    const radius = options.radius ?? DEFAULT_RADIUS;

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
