import * as THREE from 'three';

const PLANE_HEIGHT = 0;
const DEFAULT_COLOR_TINT = 0xffffff;
const DEFAULT_GRID_SIZE = 5;
const DEFAULT_MAP_URL = '/assets/textures/terrain/granite/diffuse.jpg';
const DEFAULT_METALNESS = 0.25;
const DEFAULT_NORMAL_MAP_URL = '/assets/textures/terrain/granite/normal.jpg';
const DEFAULT_NORMAL_STRENGTH = 2;
const DEFAULT_ROUGHNESS = 0.7;
const DEFAULT_TEXTURE_WORLD_SIZE = 20;
const DEFAULT_TILE_SIZE = 100;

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

type TerrainTile = {
  localX: number;
  localZ: number;
  mesh: THREE.Mesh;
};

export class Terrain {
  readonly object = new THREE.Group();

  private readonly geometry: THREE.PlaneGeometry;
  private readonly gridRadius: number;
  private readonly mapTexture: THREE.Texture;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly normalTexture: THREE.Texture;
  private readonly tileSize: number;
  private readonly tiles: TerrainTile[] = [];

  private lastCenterTileX: number | null = null;
  private lastCenterTileZ: number | null = null;

  constructor(options: TerrainOptions = {}) {
    const gridSize = options.gridSize ?? DEFAULT_GRID_SIZE;
    const textureWorldSize = options.textureWorldSize ?? DEFAULT_TEXTURE_WORLD_SIZE;

    this.validateOptions(gridSize, options.tileSize ?? DEFAULT_TILE_SIZE, textureWorldSize);

    this.tileSize = options.tileSize ?? DEFAULT_TILE_SIZE;
    this.gridRadius = Math.floor(gridSize * 0.5);
    this.geometry = new THREE.PlaneGeometry(this.tileSize, this.tileSize, 1, 1);
    this.mapTexture = createRepeatingTexture(
      options.mapUrl ?? DEFAULT_MAP_URL,
      this.tileSize / textureWorldSize,
      true,
    );
    this.normalTexture = createRepeatingTexture(
      options.normalMapUrl ?? DEFAULT_NORMAL_MAP_URL,
      this.tileSize / textureWorldSize,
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
    this.createTiles();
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

    for (const tile of this.tiles) {
      tile.mesh.position.set(
        (centerTileX + tile.localX) * this.tileSize,
        PLANE_HEIGHT,
        (centerTileZ + tile.localZ) * this.tileSize,
      );
    }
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

  private createTiles() {
    for (let localZ = -this.gridRadius; localZ <= this.gridRadius; localZ += 1) {
      for (let localX = -this.gridRadius; localX <= this.gridRadius; localX += 1) {
        const mesh = new THREE.Mesh(this.geometry, this.material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.receiveShadow = true;
        this.object.add(mesh);
        this.tiles.push({ localX, localZ, mesh });
      }
    }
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
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);

  if (useSrgb) {
    texture.colorSpace = THREE.SRGBColorSpace;
  }

  return texture;
}
