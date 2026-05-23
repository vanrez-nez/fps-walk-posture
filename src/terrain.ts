import * as THREE from 'three';

const PLANE_HEIGHT = 0;
const DEFAULT_COLOR_TINT = 0xffffff;
const DEFAULT_GRID_SIZE = 121;
const DEFAULT_MAP_URL = '/assets/textures/terrain/granite/diffuse.jpg';
const DEFAULT_METALNESS = 0.25;
const DEFAULT_NORMAL_MAP_URL = '/assets/textures/terrain/granite/normal.jpg';
const DEFAULT_NORMAL_STRENGTH = 2;
const DEFAULT_ROUGHNESS = 0.7;
const DEFAULT_TEXTURE_WORLD_SIZE = 20;
const DEFAULT_TILE_SIZE = 100;
const TEXTURE_ANISOTROPY = 8;

export type TerrainOptions = {
  colorTint?: THREE.ColorRepresentation;
  gridSize?: number;
  mapUrl?: string;
  metalness?: number;
  normalMapUrl?: string;
  normalStrength?: number;
  roughness?: number;
  textureWorldSize?: number;
  tileSize?: number;
};

export type TerrainGroundHit = {
  grounded: boolean;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  height: number;
  materialFlags: {
    slick: boolean;
  };
};

export type TerrainMovementTrace = {
  blocked: false;
  position: THREE.Vector3;
};

export type TerrainRayHit = {
  distance: number;
  hit: boolean;
  normal: THREE.Vector3;
  point: THREE.Vector3;
};

export class Terrain {
  readonly object = new THREE.Group();

  private readonly geometry: THREE.PlaneGeometry;
  private readonly mapTexture: THREE.Texture;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly normalTexture: THREE.Texture;
  private readonly tileSize: number;
  private readonly visualSize: number;

  private lastCenterTileX: number | null = null;
  private lastCenterTileZ: number | null = null;

  constructor(options: TerrainOptions = {}) {
    const gridSize = options.gridSize ?? DEFAULT_GRID_SIZE;
    const textureWorldSize = options.textureWorldSize ?? DEFAULT_TEXTURE_WORLD_SIZE;

    this.validateOptions(gridSize, options.tileSize ?? DEFAULT_TILE_SIZE, textureWorldSize);

    this.tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
    this.visualSize = this.tileSize * gridSize;
    this.geometry = new THREE.PlaneGeometry(this.visualSize, this.visualSize, 1, 1);
    this.mapTexture = createRepeatingTexture(
      options.mapUrl ?? DEFAULT_MAP_URL,
      this.visualSize / textureWorldSize,
      true,
    );
    this.normalTexture = createRepeatingTexture(
      options.normalMapUrl ?? DEFAULT_NORMAL_MAP_URL,
      this.visualSize / textureWorldSize,
      false,
    );
    this.material = new THREE.MeshStandardMaterial({
      color: options.colorTint ?? DEFAULT_COLOR_TINT,
      map: this.mapTexture,
      metalness: options.metalness ?? DEFAULT_METALNESS,
      normalMap: this.normalTexture,
      normalScale: new THREE.Vector2(
        options.normalStrength ?? DEFAULT_NORMAL_STRENGTH,
        options.normalStrength ?? DEFAULT_NORMAL_STRENGTH,
      ),
      roughness: options.roughness ?? DEFAULT_ROUGHNESS,
    });

    this.object.name = 'terrain';
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'terrain-plane';
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.receiveShadow = true;
    this.object.add(this.mesh);
    this.update(new THREE.Vector3());
  }

  dispose() {
    this.geometry.dispose();
    this.mapTexture.dispose();
    this.normalTexture.dispose();
    this.material.dispose();
  }

  update(center: THREE.Vector3) {
    const centerTileX = Math.floor(center.x / this.tileSize);
    const centerTileZ = Math.floor(center.z / this.tileSize);

    if (centerTileX === this.lastCenterTileX && centerTileZ === this.lastCenterTileZ) {
      return;
    }

    this.lastCenterTileX = centerTileX;
    this.lastCenterTileZ = centerTileZ;

    this.mesh.position.set(
      centerTileX * this.tileSize,
      PLANE_HEIGHT,
      centerTileZ * this.tileSize,
    );
  }

  getGroundHit(position: THREE.Vector3, maxDistance: number, target = createGroundHit()): TerrainGroundHit {
    const distance = position.y - PLANE_HEIGHT;

    target.grounded = distance <= maxDistance;
    target.point.set(position.x, PLANE_HEIGHT, position.z);
    target.normal.set(0, 1, 0);
    target.height = PLANE_HEIGHT;
    target.materialFlags.slick = false;

    return target;
  }

  tracePlayerMovement(_start: THREE.Vector3, end: THREE.Vector3): TerrainMovementTrace {
    return {
      blocked: false,
      position: end.clone(),
    };
  }

  raycast(ray: THREE.Ray, target = createTerrainRayHit()): TerrainRayHit {
    const directionY = ray.direction.y;

    if (Math.abs(directionY) > Number.EPSILON) {
      const distance = (PLANE_HEIGHT - ray.origin.y) / directionY;

      if (distance >= 0) {
        target.distance = distance;
        target.hit = true;
        target.normal.set(0, 1, 0);
        ray.at(distance, target.point);

        return target;
      }
    }

    target.distance = 0;
    target.hit = false;
    target.normal.set(0, 1, 0);
    target.point.copy(ray.origin);

    return target;
  }

  private validateOptions(gridSize: number, tileSize: number, textureWorldSize: number) {
    if (!Number.isInteger(gridSize) || gridSize < 1 || gridSize % 2 === 0) {
      throw new Error('Terrain gridSize must be an odd positive integer.');
    }

    if (tileSize <= 0) {
      throw new Error('Terrain tileSize must be greater than zero.');
    }

    if (textureWorldSize <= 0) {
      throw new Error('Terrain textureWorldSize must be greater than zero.');
    }
  }
}

function createTerrainRayHit(): TerrainRayHit {
  return {
    distance: 0,
    hit: false,
    normal: new THREE.Vector3(0, 1, 0),
    point: new THREE.Vector3(),
  };
}

function createGroundHit(): TerrainGroundHit {
  return {
    grounded: false,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
    height: PLANE_HEIGHT,
    materialFlags: {
      slick: false,
    },
  };
}

function createRepeatingTexture(url: string, repeat: number, useSrgb: boolean) {
  const texture = new THREE.TextureLoader().load(url);
  texture.anisotropy = TEXTURE_ANISOTROPY;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);

  if (useSrgb) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  return texture;
}
