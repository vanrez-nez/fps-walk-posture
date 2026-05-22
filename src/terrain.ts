import * as THREE from 'three';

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
}

