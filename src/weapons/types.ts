import type { WeaponOptions } from '../weapon';
import type { WeaponLightConfig, WeaponLightFlashConfig } from '../weapon-lighting';
import type { WeaponMechanicsConfig } from '../weapon-mechanics';

export type WeaponDefinition = {
  id: string;
  name: string;
  mechanics: WeaponMechanicsConfig;
  viewModel: Omit<WeaponOptions, 'renderLayer'>;
  lights: WeaponLightConfig[];
  fireLightFlash?: WeaponLightFlashConfig[];
};
