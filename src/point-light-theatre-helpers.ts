import * as THREE from 'three';
import { getProject, types } from '@theatre/core';
import studioImport from '@theatre/studio';
import type { IStudio } from '@theatre/studio';

const PROJECT_ID = 'FPS Walking';
const SHEET_ID = 'Lighting Tuning';
const OBJECT_KEY = 'Camera Point Light';
const USE_THEATRE_PERSISTENT_STORAGE = false;

type PointLightTheatreValues = {
  position: {
    x: number;
    y: number;
    z: number;
  };
};

export type PointLightTheatreHelper = {
  dispose(): void;
};

export type PointLightTheatreHelperOptions = {
  light: THREE.PointLight;
};

export async function createPointLightTheatreHelper({
  light,
}: PointLightTheatreHelperOptions): Promise<PointLightTheatreHelper> {
  const studio = resolveStudio(studioImport);
  studio.initialize({
    usePersistentStorage: USE_THEATRE_PERSISTENT_STORAGE,
  });

  const project = getProject(PROJECT_ID);
  const sheet = project.sheet(SHEET_ID);
  const pointLight = sheet.object(
    OBJECT_KEY,
    {
      position: {
        x: fixedStepNumber(light.position.x, { range: [-2, 2], step: 0.002 }),
        y: fixedStepNumber(light.position.y, { range: [-2, 2], step: 0.002 }),
        z: fixedStepNumber(light.position.z, { range: [-2, 2], step: 0.002 }),
      },
    },
    { reconfigure: true },
  );

  let disposed = false;
  let unsubscribe: (() => void) | undefined;

  const applyValues = (values: PointLightTheatreValues) => {
    light.position.set(values.position.x, values.position.y, values.position.z);
  };

  await project.ready;

  if (!disposed) {
    applyValues(pointLight.value);
    unsubscribe = pointLight.onValuesChange(applyValues);
    studio.setSelection([pointLight]);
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
