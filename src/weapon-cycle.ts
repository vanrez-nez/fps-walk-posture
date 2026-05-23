import * as THREE from 'three';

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
  requestStep(steps: number): void;
  update(delta: number): void;
  getPresentationOffset(target?: WeaponCycleOffset): WeaponCycleOffset;
}

export class BasicWeaponCycleController implements WeaponCycleController {
  private readonly maxSlot: number;
  private currentSlot = 0;
  private idealSlot = 0;
  private phase: WeaponCyclePhase = 'idle';
  private phaseTime = 0;

  constructor(slotCount = 1) {
    this.maxSlot = Math.max(Math.trunc(slotCount) - 1, MIN_SLOT);
  }

  requestSelect(slot: number) {
    this.idealSlot = this.clampSlot(slot);
  }

  requestNext() {
    this.requestStep(1);
  }

  requestPrevious() {
    this.requestStep(-1);
  }

  requestStep(steps: number) {
    const slotCount = this.maxSlot + 1;
    const nextSlot = this.idealSlot + Math.trunc(steps);

    this.idealSlot = ((nextSlot % slotCount) + slotCount) % slotCount;
  }

  update(delta: number) {
    this.phaseTime += delta;
    this.currentSlot = this.idealSlot;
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

  private clampSlot(slot: number) {
    return THREE.MathUtils.clamp(Math.trunc(slot), MIN_SLOT, this.maxSlot);
  }
}

function createWeaponCycleOffset(): WeaponCycleOffset {
  return {
    position: new THREE.Vector3(),
    rotation: new THREE.Euler(0, 0, 0, 'YXZ'),
    visible: true,
  };
}
