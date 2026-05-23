import * as THREE from 'three';
import type { WeaponDefinition } from './types';

const MATCAP_URL = '/assets/textures/matcap/metallic.png';
const MODEL_URL = '/assets/models/desert_eagle_50ae/scene.gltf';
const FIRE_FLARE_TEXTURE_URL = '/assets/textures/vfx/fire-flare.png';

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
  playerLightFireFlash: {
    color: 0xffa45c,
    decay: 0.85,
    distance: 22,
    durationFrames: 3,
    intensity: 9,
    intensityVariance: 2,
  },
  recoil: {
    cameraRotation: {
      pitchDegrees: 0.85,
      rollVarianceDegrees: 0.08,
      yawVarianceDegrees: 0.28,
    },
    maxCameraRotationDegrees: {
      pitch: 5,
      roll: 0.8,
      yaw: 1.8,
    },
    maxWeaponPosition: new THREE.Vector3(0.155, 0.16, 0.36),
    maxWeaponRotationDegrees: {
      pitch: 129,
      roll: 65,
      yaw: 14,
    },
    returnSeconds: 0.16,
    weaponPosition: {
      offset: new THREE.Vector3(0, -0.008, 0.055),
      variance: new THREE.Vector3(0.003, 0.002, 0.008),
    },
    weaponRotation: {
      pitchDegrees: 18.4,
      rollVarianceDegrees: 0.6,
      yawVarianceDegrees: 0.35,
    },
  },
  firePlanes: [
    {
      durationFrames: 3,
      name: 'desert-eagle-fire-flare',
      opacity: 0.95,
      opacityVariance: 0.12,
      position: new THREE.Vector3(-0.25, -0.08, -0.95),
      rotation: new THREE.Euler(0, 0, THREE.MathUtils.degToRad(-8), 'YXZ'),
      rotationZVariance: THREE.MathUtils.degToRad(18),
      size: new THREE.Vector2(0.24, 0.24),
      scaleVariance: 0.04,
      textureUrl: FIRE_FLARE_TEXTURE_URL,
    },
  ],
  fireTrail: {
    catchupDelayFrames: 2,
    color: 0xfff1bd,
    depthTest: false,
    firePlaneName: 'desert-eagle-fire-flare',
    gradientColor: 0xff6428,
    maxParticles: 24,
    maxTravelDistance: 260,
    opacity: 0.9,
    speed: 1500,
    thickness: 3.5,
    trailLength: 14,
  },
};
