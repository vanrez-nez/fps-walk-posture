import { AR23_LIBERATOR } from './ar23-liberator';
import { DESERT_EAGLE_50AE } from './desert-eagle-50ae';

export type { PlayerLightFireFlashConfig, WeaponDefinition } from './types';

export const WEAPON_DEFINITIONS = [
  AR23_LIBERATOR,
  DESERT_EAGLE_50AE,
] as const;
