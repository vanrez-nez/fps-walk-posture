import type { WeaponOptions } from '../weapon';
import type { WeaponLightConfig } from '../weapon-lighting';

export type WeaponDefinition = {
  id: string;
  name: string;
  viewModel: Omit<WeaponOptions, 'renderLayer'>;
  lights: WeaponLightConfig[];
};
