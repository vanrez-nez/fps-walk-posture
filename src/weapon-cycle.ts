import * as THREE from 'three';

const MAX_SLOT = 8;
const MIN_SLOT = 0;

export type WeaponCyclePhase = 'idle' | 'lowering' | 'holstered' | 'raising' | 'reloading';

export type WeaponCycleOffset = {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  visible: boolean;
};

export type WeaponCycleState = {
  phase: WeaponCyclePhase;
  currentSlot: number;
  idealSlot: number;
  phaseTime: number;
};

export interface WeaponCycleController {
  requestSelect(slot: number): void;
  requestNext(): void;
  requestPrevious(): void;
  update(delta: number): void;
  getPresentationOffset(target?: WeaponCycleOffset): WeaponCycleOffset;
}

export class BasicWeaponCycleController implements WeaponCycleController {
  private currentSlot = 0;
  private idealSlot = 0;
  private phase: WeaponCyclePhase = 'idle';
  private phaseTime = 0;

  requestSelect(slot: number) {
    this.idealSlot = clampSlot(slot);
  }

  requestNext() {
    this.idealSlot = this.idealSlot === MAX_SLOT ? MIN_SLOT : this.idealSlot + 1;
  }

  requestPrevious() {
    this.idealSlot = this.idealSlot === MIN_SLOT ? MAX_SLOT : this.idealSlot - 1;
  }

  update(delta: number) {
    this.phaseTime += delta;
    // Future flow: idle -> lowering -> holstered -> raising -> idle.
    // Reload can be modeled as its own interruptible phase later.
  }

  getPresentationOffset(target = createWeaponCycleOffset()): WeaponCycleOffset {
    target.position.set(0, 0, 0);
    target.rotation.set(0, 0, 0, 'YXZ');
    target.visible = true;

    return target;
  }

  getState(): WeaponCycleState {
    return {
      phase: this.phase,
      currentSlot: this.currentSlot,
      idealSlot: this.idealSlot,
      phaseTime: this.phaseTime,
    };
  }
}

function clampSlot(slot: number) {
  return THREE.MathUtils.clamp(Math.trunc(slot), MIN_SLOT, MAX_SLOT);
}

function createWeaponCycleOffset(): WeaponCycleOffset {
  return {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };
}
