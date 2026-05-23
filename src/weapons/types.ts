import type * as THREE from 'three';
import type { WeaponOptions } from '../weapon';
import type { WeaponFirePlaneConfig, WeaponLightConfig, WeaponLightFlashConfig } from '../weapon-lighting';
import type { WeaponMechanicsConfig } from '../weapon-mechanics';
import type { WeaponRecoilConfig } from '../weapon-recoil';
import type { WeaponFireTrailConfig } from '../trail-particles';

export type PlayerLightFireFlashConfig = {
  color: THREE.ColorRepresentation;
  decay: number;
  distance: number;
  durationFrames: number;
  intensity: number;
  intensityVariance?: number;
};

export type WeaponDefinition = {
  id: string;
  name: string;
  mechanics: WeaponMechanicsConfig;
  viewModel: Omit<WeaponOptions, 'renderLayer'>;
  lights: WeaponLightConfig[];
  fireLightFlash?: WeaponLightFlashConfig[];
  firePlanes?: WeaponFirePlaneConfig[];
  fireTrail?: WeaponFireTrailConfig;
  playerLightFireFlash?: PlayerLightFireFlashConfig;
  recoil?: WeaponRecoilConfig;
};
