import * as THREE from 'three';
import type { WeaponDefinition } from './types';

const MATCAP_URL = '/assets/textures/matcap/metallic.png';
const MODEL_URL = '/assets/models/ar23_liberator_helldivers_2/scene.gltf';
const FIRE_FLARE_TEXTURE_URL = '/assets/textures/vfx/fire-flare.png';

export const AR23_LIBERATOR: WeaponDefinition = {
  id: 'ar23-liberator',
  name: 'AR-23 Liberator',
  mechanics: {
    displayName: 'AR-23 Liberator',
    ammunition: {
      autoReloadOnEmpty: true,
      magazineCapacity: 45,
      reloadTimeSeconds: 2.25,
      reserveRounds: 270,
    },
    defaultFireMode: 'fullyAutomatic',
    supportedFireModes: [
      {
        mode: 'semiAutomatic',
        roundsPerMinute: 640,
      },
      {
        fireIntervalVarianceRatio: 0.025,
        mode: 'fullyAutomatic',
        roundsPerMinute: 640,
      },
    ],
    timingVariance: {
      fireIntervalRatio: 0.01,
      reloadTimeSeconds: 0.08,
    },
  },
  viewModel: {
    url: MODEL_URL,
    baseOffset: new THREE.Vector3(0.08, -0.12, -0.13),
    baseRotation: new THREE.Euler(0, -Math.PI / 2, 0, 'YXZ'),
    baseScale: 1,
    matcap: {
      color: 0xdfe8f5,
      enabled: true,
      intensity: 0.28,
      textureUrl: MATCAP_URL,
    },
  },
  lights: [
    {
      name: 'weapon-key-light',
      color: 0xffeacb,
      decay: 5.3,
      distance: 2.25,
      enabled: false,
      intensity: 5.3,
      position: new THREE.Vector3(-0.35, -0.098, -1.55),
    },
    {
      name: 'weapon-fill-light',
      color: 0xd7e3ff,
      decay: 1.5,
      distance: 0.25,
      intensity: 1.12,
      position: new THREE.Vector3(0, 0.145, -0.16),
    },
    {
      name: 'weapon-rim-light',
      color: 0xcddde2,
      decay: 1.24,
      distance: 1.11,
      intensity: 0.2,
      position: new THREE.Vector3(-0.22, -0.05, -1.05),
    },
  ],
  fireLightFlash: [
    {
      durationFrames: 2,
      lightName: 'weapon-key-light',
    },
  ],
  playerLightFireFlash: {
    color: 0xFCDFC4,
    decay: 1.15,
    distance: 35,
    durationFrames: 2,
    intensity: 25,
    intensityVariance: 1.5,
  },
  recoil: {
    cameraRotation: {
      pitchDegrees: 0.22,
      rollVarianceDegrees: 0.025,
      yawVarianceDegrees: 0.08,
    },
    maxCameraRotationDegrees: {
      pitch: 1.4,
      roll: 0.25,
      yaw: 0.45,
    },
    maxWeaponPosition: new THREE.Vector3(0.03, 0.025, 0.045),
    maxWeaponRotationDegrees: {
      pitch: 4,
      roll: 3,
      yaw: 2,
    },
    returnSeconds: 0.385,
    weaponPosition: {
      offset: new THREE.Vector3(0, -0.002, 0.005),
      variance: new THREE.Vector3(0.002, 0.001, 0.001),
    },
    weaponRotation: {
      pitchDegrees: 1.65,
      rollVarianceDegrees: 0.35,
      yawVarianceDegrees: 0.58,
    },
  },
  firePlanes: [
    {
      durationFrames: 2,
      name: 'weapon-fire-flare',
      opacity: 1,
      opacityVariance: 0.12,
      position: new THREE.Vector3(-0.23, 0.045, 0.01),
      rotation: new THREE.Euler(0, THREE.MathUtils.degToRad(90), 0, 'YXZ'),
      rotationZVariance: THREE.MathUtils.degToRad(4),
      size: new THREE.Vector2(0.15, 0.15),
      scaleVariance: 0.015,
      textureUrl: FIRE_FLARE_TEXTURE_URL,
    },
  ],
  fireTrail: {
    catchupDelayFrames: 4,
    color: 0xfff2c4,
    depthTest: true,
    firePlaneName: 'weapon-fire-flare',
    gradientColor: 0xff8a2f,
    maxParticles: 40,
    maxTravelDistance: 320,
    opacity: 1,
    speed: 300,
    thickness: 3,
    trailLength: 30,
  },
};
