import * as THREE from 'three';
import { getProject, types } from '@theatre/core';
import studioImport from '@theatre/studio';
import type { IStudio } from '@theatre/studio';
import type { Weapon } from './weapon';

const PROJECT_ID = 'FPS Walking';
const SHEET_ID = 'Weapon Tuning';
const OBJECT_KEY = 'AR-23 Liberator Viewmodel';
const USE_THEATRE_PERSISTENT_STORAGE = false;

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
  bob: {
    frequencyScale: number;
    lateralScale: number;
    verticalScale: number;
  };
  idleBreath: {
    intensity: number;
    scale: number;
  };
  landing: {
    dropScale: number;
  };
  movementLag: {
    duration: number;
    max: number;
    scale: number;
  };
  speed: {
    reference: number;
  };
  turnLag: {
    averageFrames: number;
    maxDegrees: number;
    scale: number;
  };
};

export type WeaponTheatreHelper = {
  dispose(): void;
};

export type WeaponTheatreHelperOptions = {
  weapon: Weapon;
};

export async function createWeaponTheatreHelper({ weapon }: WeaponTheatreHelperOptions): Promise<WeaponTheatreHelper> {
  const studio = resolveStudio(studioImport);
  studio.initialize({
    usePersistentStorage: USE_THEATRE_PERSISTENT_STORAGE,
  });

  const baseOffset = weapon.getBaseOffset();
  const baseRotation = weapon.getBaseRotation();
  const presentationTuning = weapon.getPresentationTuning();
  const project = getProject(PROJECT_ID);
  const sheet = project.sheet(SHEET_ID);
  const viewmodel = sheet.object(
    OBJECT_KEY,
    {
      offset: {
        x: fixedStepNumber(baseOffset.x, { range: [-1, 1], step: 0.002 }),
        y: fixedStepNumber(baseOffset.y, { range: [-1, 1], step: 0.002 }),
        z: fixedStepNumber(baseOffset.z, { range: [-2, 0.25], step: 0.002 }),
      },
      rotationDeg: {
        x: fixedStepNumber(THREE.MathUtils.radToDeg(baseRotation.x), { range: [-180, 180], step: 0.25 }),
        y: fixedStepNumber(THREE.MathUtils.radToDeg(baseRotation.y), { range: [-180, 180], step: 0.25 }),
        z: fixedStepNumber(THREE.MathUtils.radToDeg(baseRotation.z), { range: [-180, 180], step: 0.25 }),
      },
      scale: fixedStepNumber(weapon.getBaseScale(), { range: [0.25, 2], step: 0.005 }),
      bob: {
        frequencyScale: fixedStepNumber(presentationTuning.bobFrequencyScale, {
          range: [0.1, 2],
          step: 0.005,
        }),
        lateralScale: fixedStepNumber(presentationTuning.bobLateralScale, {
          range: [0, 0.1],
          step: 0.00005,
        }),
        verticalScale: fixedStepNumber(presentationTuning.bobVerticalScale, {
          range: [0, 0.15],
          step: 0.00005,
        }),
      },
      idleBreath: {
        intensity: fixedStepNumber(presentationTuning.idleBreathIntensity, {
          range: [0, 2],
          step: 0.005,
        }),
        scale: fixedStepNumber(presentationTuning.idleBreathScale, {
          range: [0, 3],
          step: 0.005,
        }),
      },
      landing: {
        dropScale: fixedStepNumber(presentationTuning.landingDropScale, { range: [0, 0.3], step: 0.0005 }),
      },
      movementLag: {
        duration: fixedStepNumber(presentationTuning.movementLagDuration, {
          range: [0.05, 1.2],
          step: 0.005,
        }),
        max: fixedStepNumber(presentationTuning.movementLagMax, { range: [0, 0.3], step: 0.0005 }),
        scale: fixedStepNumber(presentationTuning.movementLagScale, {
          range: [0, 0.3],
          step: 0.0005,
        }),
      },
      speed: {
        reference: fixedStepNumber(presentationTuning.speedReference, { range: [0.5, 20], step: 0.05 }),
      },
      turnLag: {
        averageFrames: fixedStepNumber(presentationTuning.turnLagAverageFrames, { range: [1, 64], step: 1 }),
        maxDegrees: fixedStepNumber(presentationTuning.turnLagMaxDegrees, { range: [0, 30], step: 0.25 }),
        scale: fixedStepNumber(presentationTuning.turnLagScale, { range: [0, 1], step: 0.005 }),
      },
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
    weapon.setPresentationTuning({
      bobFrequencyScale: values.bob.frequencyScale,
      bobLateralScale: values.bob.lateralScale,
      bobVerticalScale: values.bob.verticalScale,
      idleBreathIntensity: values.idleBreath.intensity,
      idleBreathScale: values.idleBreath.scale,
      landingDropScale: values.landing.dropScale,
      movementLagDuration: values.movementLag.duration,
      movementLagMax: values.movementLag.max,
      movementLagScale: values.movementLag.scale,
      speedReference: values.speed.reference,
      turnLagAverageFrames: values.turnLag.averageFrames,
      turnLagMaxDegrees: values.turnLag.maxDegrees,
      turnLagScale: values.turnLag.scale,
    });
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

function fixedStepNumber(defaultValue: number, options: { range: [number, number]; step: number }) {
  return types.number(defaultValue, {
    range: options.range,
    nudgeMultiplier: options.step,
    nudgeFn: fixedStepNudge,
  });
}

function fixedStepNudge({
  config,
  deltaX,
  magnitude,
}: {
  config: { nudgeMultiplier?: number };
  deltaX: number;
  magnitude: number;
}) {
  return deltaX * magnitude * (config.nudgeMultiplier ?? 1);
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
