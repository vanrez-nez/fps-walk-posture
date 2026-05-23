import * as THREE from 'three';

export const DEFAULT_RENDER_LAYER = 0;
export const WEAPON_RENDER_LAYER = 1;

export function enableLayerRecursive(object: THREE.Object3D, layer: number) {
  object.traverse((child) => {
    child.layers.enable(layer);
  });
}

export function setLayerRecursive(object: THREE.Object3D, layer: number) {
  object.traverse((child) => {
    child.layers.set(layer);
  });
}
