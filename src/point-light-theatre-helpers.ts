import * as THREE from 'three';
import { getProject, types } from '@theatre/core';
import studioImport from '@theatre/studio';
import type { ISheet, ISheetObject, UnknownShorthandCompoundProps } from '@theatre/core';
import type { IStudio } from '@theatre/studio';

const PROJECT_ID = 'FPS Walking';
const SHEET_ID = 'Lighting Tuning';
const CHARACTER_OBJECT_KEY = 'Character Camera Light';
const HEMISPHERE_OBJECT_KEY = 'Environment Hemisphere Light';
const SUN_OBJECT_KEY = 'Environment Sun Light';
const USE_THEATRE_PERSISTENT_STORAGE = false;

type RgbaValues = {
  r: number;
  g: number;
  b: number;
  a: number;
};

type LightTheatreValues = {
  enabled: boolean;
  position: {
    x: number;
    y: number;
    z: number;
  };
  color: RgbaValues;
  intensity: number;
  distance: number;
  decay: number;
};

type DirectionalLightTheatreValues = {
  enabled: boolean;
  position: {
    x: number;
    y: number;
    z: number;
  };
  color: RgbaValues;
  intensity: number;
};

type HemisphereLightTheatreValues = {
  enabled: boolean;
  skyColor: RgbaValues;
  groundColor: RgbaValues;
  intensity: number;
};

type WeaponFirePlaneTheatreValues = {
  debugVisible: boolean;
  depthTest: boolean;
  depthWrite: boolean;
  position: {
    x: number;
    y: number;
    z: number;
  };
  rotation: {
    x: number;
    y: number;
    z: number;
  };
  size: {
    x: number;
    y: number;
  };
  color: RgbaValues;
  opacity: number;
  renderOrder: number;
};

type LightControlRanges = {
  distance: [number, number];
  distanceStep: number;
  intensity: [number, number];
  position: [number, number];
};

type LightRegistration = {
  objectKey: string;
  theatreObject: ISheetObject<UnknownShorthandCompoundProps>;
  applyValues(values: unknown): void;
  unsubscribe?: () => void;
};

export type LightingTheatreHelper = {
  dispose(): void;
};

export type PointLightTheatreHelper = LightingTheatreHelper;

export type LightingTheatreHelperOptions = {
  characterLight: THREE.PointLight;
  directionalLight?: THREE.DirectionalLight;
  hemisphereLight?: THREE.HemisphereLight;
  weaponFirePlanes: readonly THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  weaponLights: readonly THREE.PointLight[];
};

export type PointLightTheatreHelperOptions = {
  light: THREE.PointLight;
};

export async function createLightingTheatreHelper({
  characterLight,
  directionalLight,
  hemisphereLight,
  weaponFirePlanes,
  weaponLights,
}: LightingTheatreHelperOptions): Promise<LightingTheatreHelper> {
  const studio = resolveStudio(studioImport);
  studio.initialize({
    usePersistentStorage: USE_THEATRE_PERSISTENT_STORAGE,
  });

  const project = getProject(PROJECT_ID);
  const sheet = project.sheet(SHEET_ID);
  const registrations = [
    ...(hemisphereLight !== undefined ? [registerHemisphereLight(sheet, HEMISPHERE_OBJECT_KEY, hemisphereLight)] : []),
    ...(directionalLight !== undefined ? [registerDirectionalLight(sheet, SUN_OBJECT_KEY, directionalLight)] : []),
    registerPointLight(sheet, CHARACTER_OBJECT_KEY, characterLight, {
      distance: [0, 150],
      distanceStep: 0.1,
      intensity: [0, 12],
      position: [-5, 5],
    }),
    ...weaponLights.map((light, index) =>
      registerPointLight(sheet, weaponLightObjectKey(light, index), light, {
        distance: [0, 8],
        distanceStep: 0.01,
        intensity: [0, 8],
        position: [-5, 5],
      }),
    ),
    ...weaponFirePlanes.map((plane, index) => registerWeaponFirePlane(sheet, weaponFirePlaneObjectKey(plane, index), plane)),
  ];

  let disposed = false;

  await project.ready;

  if (!disposed) {
    for (const registration of registrations) {
      registration.applyValues(registration.theatreObject.value);
      registration.unsubscribe = registration.theatreObject.onValuesChange((values) => {
        registration.applyValues(values);
      });
    }

    studio.setSelection(registrations.map((registration) => registration.theatreObject));
  }

  return {
    dispose() {
      disposed = true;
      for (const registration of registrations) {
        registration.unsubscribe?.();
        sheet.detachObject(registration.objectKey);
      }
    },
  };
}

export async function createPointLightTheatreHelper({
  light,
}: PointLightTheatreHelperOptions): Promise<PointLightTheatreHelper> {
  return createLightingTheatreHelper({
    characterLight: light,
    weaponFirePlanes: [],
    weaponLights: [],
  });
}

function registerPointLight(
  sheet: ISheet,
  objectKey: string,
  light: THREE.PointLight,
  ranges: LightControlRanges,
): LightRegistration {
  const theatreObject = sheet.object(
    objectKey,
    {
      enabled: types.boolean(light.visible),
      position: {
        x: fixedStepNumber(light.position.x, { range: ranges.position, step: 0.002 }),
        y: fixedStepNumber(light.position.y, { range: ranges.position, step: 0.002 }),
        z: fixedStepNumber(light.position.z, { range: ranges.position, step: 0.002 }),
      },
      color: types.rgba(colorToRgba(light.color)),
      intensity: fixedStepNumber(light.intensity, { range: ranges.intensity, step: 0.01 }),
      distance: fixedStepNumber(light.distance, {
        range: ranges.distance,
        step: ranges.distanceStep,
      }),
      decay: fixedStepNumber(light.decay, { range: [0, 4], step: 0.01 }),
    },
    { reconfigure: true },
  );

  return {
    objectKey,
    applyValues: (values: unknown) => {
      applyPointLightValues(light, values as LightTheatreValues);
    },
    theatreObject: theatreObject as unknown as ISheetObject<UnknownShorthandCompoundProps>,
  };
}

function registerDirectionalLight(
  sheet: ISheet,
  objectKey: string,
  light: THREE.DirectionalLight,
): LightRegistration {
  const theatreObject = sheet.object(
    objectKey,
    {
      enabled: types.boolean(light.visible),
      position: {
        x: fixedStepNumber(light.position.x, { range: [-20, 20], step: 0.01 }),
        y: fixedStepNumber(light.position.y, { range: [-20, 20], step: 0.01 }),
        z: fixedStepNumber(light.position.z, { range: [-20, 20], step: 0.01 }),
      },
      color: types.rgba(colorToRgba(light.color)),
      intensity: fixedStepNumber(light.intensity, { range: [0, 8], step: 0.01 }),
    },
    { reconfigure: true },
  );

  return {
    objectKey,
    applyValues: (values: unknown) => {
      applyDirectionalLightValues(light, values as DirectionalLightTheatreValues);
    },
    theatreObject: theatreObject as unknown as ISheetObject<UnknownShorthandCompoundProps>,
  };
}

function registerHemisphereLight(
  sheet: ISheet,
  objectKey: string,
  light: THREE.HemisphereLight,
): LightRegistration {
  const theatreObject = sheet.object(
    objectKey,
    {
      enabled: types.boolean(light.visible),
      skyColor: types.rgba(colorToRgba(light.color)),
      groundColor: types.rgba(colorToRgba(light.groundColor)),
      intensity: fixedStepNumber(light.intensity, { range: [0, 8], step: 0.01 }),
    },
    { reconfigure: true },
  );

  return {
    objectKey,
    applyValues: (values: unknown) => {
      applyHemisphereLightValues(light, values as HemisphereLightTheatreValues);
    },
    theatreObject: theatreObject as unknown as ISheetObject<UnknownShorthandCompoundProps>,
  };
}

function registerWeaponFirePlane(
  sheet: ISheet,
  objectKey: string,
  plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>,
): LightRegistration {
  const theatreObject = sheet.object(
    objectKey,
    {
      debugVisible: types.boolean(plane.visible),
      depthTest: types.boolean(plane.material.depthTest),
      depthWrite: types.boolean(plane.material.depthWrite),
      position: {
        x: fixedStepNumber(plane.position.x, { range: [-5, 5], step: 0.002 }),
        y: fixedStepNumber(plane.position.y, { range: [-5, 5], step: 0.002 }),
        z: fixedStepNumber(plane.position.z, { range: [-5, 5], step: 0.002 }),
      },
      rotation: {
        x: fixedStepNumber(THREE.MathUtils.radToDeg(plane.rotation.x), { range: [-180, 180], step: 0.05 }),
        y: fixedStepNumber(THREE.MathUtils.radToDeg(plane.rotation.y), { range: [-180, 180], step: 0.05 }),
        z: fixedStepNumber(THREE.MathUtils.radToDeg(plane.rotation.z), { range: [-180, 180], step: 0.05 }),
      },
      size: {
        x: fixedStepNumber(plane.scale.x, { range: [0, 2], step: 0.002 }),
        y: fixedStepNumber(plane.scale.y, { range: [0, 2], step: 0.002 }),
      },
      color: types.rgba(colorToRgba(plane.material.color)),
      opacity: fixedStepNumber(plane.material.opacity, { range: [0, 1], step: 0.01 }),
      renderOrder: fixedStepNumber(plane.renderOrder, { range: [-100, 1000], step: 1 }),
    },
    { reconfigure: true },
  );

  return {
    objectKey,
    applyValues: (values: unknown) => {
      applyWeaponFirePlaneValues(plane, values as WeaponFirePlaneTheatreValues);
    },
    theatreObject: theatreObject as unknown as ISheetObject<UnknownShorthandCompoundProps>,
  };
}

function applyPointLightValues(light: THREE.PointLight, values: LightTheatreValues) {
  light.visible = values.enabled;
  light.position.set(values.position.x, values.position.y, values.position.z);
  setLightColor(light.color, values.color);
  light.intensity = values.intensity;
  light.distance = values.distance;
  light.decay = values.decay;
}

function applyDirectionalLightValues(light: THREE.DirectionalLight, values: DirectionalLightTheatreValues) {
  light.visible = values.enabled;
  light.position.set(values.position.x, values.position.y, values.position.z);
  setLightColor(light.color, values.color);
  light.intensity = values.intensity;
}

function applyHemisphereLightValues(light: THREE.HemisphereLight, values: HemisphereLightTheatreValues) {
  light.visible = values.enabled;
  setLightColor(light.color, values.skyColor);
  setLightColor(light.groundColor, values.groundColor);
  light.intensity = values.intensity;
}

function applyWeaponFirePlaneValues(
  plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>,
  values: WeaponFirePlaneTheatreValues,
) {
  plane.visible = values.debugVisible;
  plane.material.depthTest = values.depthTest;
  plane.material.depthWrite = values.depthWrite;
  plane.material.needsUpdate = true;
  plane.position.set(values.position.x, values.position.y, values.position.z);
  plane.rotation.set(
    THREE.MathUtils.degToRad(values.rotation.x),
    THREE.MathUtils.degToRad(values.rotation.y),
    THREE.MathUtils.degToRad(values.rotation.z),
    'YXZ',
  );
  plane.scale.set(Math.max(values.size.x, 0), Math.max(values.size.y, 0), 1);
  setLightColor(plane.material.color, values.color);
  plane.material.opacity = THREE.MathUtils.clamp(values.opacity, 0, 1);
  plane.renderOrder = Math.trunc(values.renderOrder);
}

function setLightColor(color: THREE.Color, values: RgbaValues) {
  color.setRGB(
    clampColorChannel(values.r),
    clampColorChannel(values.g),
    clampColorChannel(values.b),
    THREE.SRGBColorSpace,
  );
}

function colorToRgba(color: THREE.Color): RgbaValues {
  const srgbColor = color.clone().convertLinearToSRGB();

  return {
    r: srgbColor.r,
    g: srgbColor.g,
    b: srgbColor.b,
    a: 1,
  };
}

function clampColorChannel(value: number) {
  return THREE.MathUtils.clamp(value, 0, 1);
}

function weaponLightObjectKey(light: THREE.PointLight, index: number) {
  const name = light.name.trim();

  if (!name) {
    return `Weapon Light ${index + 1}`;
  }

  return titleCase(name.replace(/[-_]+/g, ' '));
}

function weaponFirePlaneObjectKey(plane: THREE.Mesh, index: number) {
  const name = plane.name.trim();

  if (!name) {
    return `Weapon Fire Plane ${index + 1}`;
  }

  return titleCase(name.replace(/[-_]+/g, ' '));
}

function titleCase(value: string) {
  return value.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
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
