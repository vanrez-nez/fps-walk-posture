import * as THREE from 'three';
import type { WeaponDefinition } from './types';

const MATCAP_URL = '/assets/textures/matcap/metallic.png';
const MODEL_URL = '/assets/models/desert_eagle_50ae/scene.gltf';

export const DESERT_EAGLE_50AE: WeaponDefinition = {
  id: 'desert-eagle-50ae',
  name: 'Desert Eagle .50 AE',
  mechanics: {
    displayName: 'Desert Eagle .50 AE',
    ammunition: {
      autoReloadOnEmpty: true,
      magazineCapacity: 7,
      reloadTimeSeconds: 1.85,
      reserveRounds: 49,
    },
    defaultFireMode: 'semiAutomatic',
    supportedFireModes: [
      {
        mode: 'semiAutomatic',
        roundsPerMinute: 240,
      },
    ],
    timingVariance: {
      fireIntervalRatio: 0.015,
      reloadTimeSeconds: 0.06,
    },
  },
  viewModel: {
    url: MODEL_URL,
    baseOffset: new THREE.Vector3(0.16, -0.18, -0.84),
    baseRotation: new THREE.Euler(0, Math.PI, 0, 'YXZ'),
    baseScale: 1,
    matcap: {
      color: 0xf2f4f7,
      enabled: false,
      intensity: 0.32,
      textureUrl: MATCAP_URL,
    },
    targetSize: 0.44,
  },
  lights: [
    {
      name: 'desert-eagle-key-light',
      color: 0xffe6c7,
      decay: 2.6,
      distance: 1.4,
      enabled: false,
      intensity: 2.8,
      position: new THREE.Vector3(-0.25, -0.08, -0.95),
    },
    {
      name: 'desert-eagle-fill-light',
      color: 0xd6e2ff,
      decay: 1.8,
      distance: 0.85,
      intensity: 0.85,
      position: new THREE.Vector3(0.34, 0.16, -0.38),
    },
    {
      name: 'desert-eagle-rim-light',
      color: 0xf5fbff,
      decay: 2.2,
      distance: 1.2,
      intensity: 1.15,
      position: new THREE.Vector3(-0.18, 0.24, -0.75),
    },
  ],
  fireLightFlash: [
    {
      durationFrames: 3,
      lightName: 'desert-eagle-key-light',
    },
  ],
};
