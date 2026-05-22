import * as THREE from 'three';

const PLANE_HEIGHT = 0;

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

export class Terrain {
  readonly object: THREE.Mesh;

  constructor(size = 2000) {
    this.object = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshStandardMaterial({ color: 0x777d72, roughness: 0.92 }),
    );
    this.object.name = 'terrain';
    this.object.rotation.x = -Math.PI / 2;
    this.object.receiveShadow = true;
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
