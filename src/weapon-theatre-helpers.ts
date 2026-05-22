import * as THREE from 'three';
import { getProject, types } from '@theatre/core';
import studioImport from '@theatre/studio';
import type { IStudio } from '@theatre/studio';
import type { Weapon } from './weapon';

const PROJECT_ID = 'FPS Walking';
const SHEET_ID = 'Weapon Tuning';
const OBJECT_KEY = 'AR-23 Liberator Viewmodel';

type WeaponTheatreValues = {
  offset: {
    x: number;
    y: number;
    z: number;
  };
  rotationDeg: {
    x: number;
    y: number;
    z: number;
  };
  scale: number;
};

export type WeaponTheatreHelper = {
  dispose(): void;
};

export type WeaponTheatreHelperOptions = {
  weapon: Weapon;
};

export async function createWeaponTheatreHelper({ weapon }: WeaponTheatreHelperOptions): Promise<WeaponTheatreHelper> {
  const studio = resolveStudio(studioImport);
  studio.initialize();

  const baseOffset = weapon.getBaseOffset();
  const baseRotation = weapon.getBaseRotation();
  const project = getProject(PROJECT_ID);
  const sheet = project.sheet(SHEET_ID);
  const viewmodel = sheet.object(
    OBJECT_KEY,
    {
      offset: {
        x: types.number(baseOffset.x, { range: [-1, 1], nudgeMultiplier: 0.01 }),
        y: types.number(baseOffset.y, { range: [-1, 1], nudgeMultiplier: 0.01 }),
        z: types.number(baseOffset.z, { range: [-2, 0.25], nudgeMultiplier: 0.01 }),
      },
      rotationDeg: {
        x: types.number(THREE.MathUtils.radToDeg(baseRotation.x), { range: [-180, 180], nudgeMultiplier: 1 }),
        y: types.number(THREE.MathUtils.radToDeg(baseRotation.y), { range: [-180, 180], nudgeMultiplier: 1 }),
        z: types.number(THREE.MathUtils.radToDeg(baseRotation.z), { range: [-180, 180], nudgeMultiplier: 1 }),
      },
      scale: types.number(weapon.getBaseScale(), { range: [0.25, 2], nudgeMultiplier: 0.01 }),
    },
    { reconfigure: true },
  );

  let disposed = false;
  let unsubscribe: (() => void) | undefined;

  const offset = new THREE.Vector3();
  const rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  const applyValues = (values: WeaponTheatreValues) => {
    offset.set(values.offset.x, values.offset.y, values.offset.z);
    rotation.set(
      THREE.MathUtils.degToRad(values.rotationDeg.x),
      THREE.MathUtils.degToRad(values.rotationDeg.y),
      THREE.MathUtils.degToRad(values.rotationDeg.z),
      'YXZ',
    );

    weapon.setBaseOffset(offset);
    weapon.setBaseRotation(rotation);
    weapon.setBaseScale(values.scale);
  };

  await project.ready;

  if (!disposed) {
    applyValues(viewmodel.value);
    unsubscribe = viewmodel.onValuesChange(applyValues);
    studio.setSelection([viewmodel]);
  }

  return {
    dispose() {
      disposed = true;
      unsubscribe?.();
      sheet.detachObject(OBJECT_KEY);
    },
  };
}

function resolveStudio(importValue: unknown): IStudio {
  const firstDefault = (importValue as { default?: unknown }).default;
  const secondDefault = (firstDefault as { default?: unknown } | undefined)?.default;
  const candidates = [importValue, firstDefault, secondDefault];
  const studio = candidates.find(isStudio);

  if (!studio) {
    throw new Error('Unable to resolve Theatre Studio from @theatre/studio import.');
  }

  return studio;
}

function isStudio(candidate: unknown): candidate is IStudio {
  return typeof (candidate as Partial<IStudio> | null)?.initialize === 'function';
}
