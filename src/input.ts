import type { ScrollSnapInput } from './scroll-snap-input';

const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const SPRINT_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const CROUCH_KEYS = new Set(['ControlLeft', 'ControlRight', 'KeyC']);
const PRIMARY_MOUSE_BUTTON = 0;
const SECONDARY_MOUSE_BUTTON = 2;
const PRIMARY_ACQUIRE_SUPPRESS_MS = 500;
const WEAPON_SLOT_KEYS = new Map([
  ['Digit1', 1],
  ['Digit2', 2],
  ['Digit3', 3],
  ['Digit4', 4],
  ['Digit5', 5],
  ['Digit6', 6],
  ['Digit7', 7],
  ['Digit8', 8],
  ['Digit9', 9],
]);

export type WeaponSelectIntent = {
  next: boolean;
  previous: boolean;
  slot: number | null;
  steps: number;
};

export type InputSnapshot = {
  moveX: number;
  moveZ: number;
  lookX: number;
  lookY: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  sprintHeld: boolean;
  crouchHeld: boolean;
  attackHeld: boolean;
  blockHeld: boolean;
  weaponSelect: WeaponSelectIntent;
};

export type InputControllerOptions = {
  onAttackPressed?: () => void;
  onAttackReleased?: () => void;
};

export class InputController {
  private readonly keys = new Set<string>();
  private readonly mouseButtons = new Set<number>();

  private isDragging = false;
  private isPointerLocked = false;
  private hasAttemptedGameCapture = false;
  private jumpPressed = false;
  private lookX = 0;
  private lookY = 0;
  private primaryAcquireSuppressTimeout = 0;
  private suppressPrimaryButtonUntilRelease = false;
  private weaponNext = false;
  private weaponPrevious = false;
  private weaponSlot: number | null = null;

  constructor(
    private readonly domElement: HTMLElement,
    private readonly scrollSnapInput?: ScrollSnapInput,
    private readonly options: InputControllerOptions = {},
  ) {
    this.domElement.tabIndex = 0;
    this.bindEvents();
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerdown', this.handleDocumentPointerDown, true);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.clearTimeout(this.primaryAcquireSuppressTimeout);
  }

  sampleFrame(): InputSnapshot {
    const scrollSteps = this.scrollSnapInput?.consumeSteps() ?? 0;
    const snapshot = {
      moveX: Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA')),
      moveZ: Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS')),
      lookX: this.lookX,
      lookY: this.lookY,
      jumpPressed: this.jumpPressed,
      jumpHeld: this.keys.has('Space'),
      sprintHeld: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      crouchHeld: this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC'),
      attackHeld: this.mouseButtons.has(0),
      blockHeld: this.mouseButtons.has(2),
      weaponSelect: {
        next: this.weaponNext || scrollSteps > 0,
        previous: this.weaponPrevious || scrollSteps < 0,
        slot: this.weaponSlot,
        steps: scrollSteps,
      },
    };

    this.lookX = 0;
    this.lookY = 0;
    this.jumpPressed = false;
    this.weaponNext = false;
    this.weaponPrevious = false;
    this.weaponSlot = null;

    return snapshot;
  }

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerdown', this.handleDocumentPointerDown, true);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.domElement.addEventListener('mousedown', this.handleMouseDown);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    if (shouldIgnoreKeyboardEvent(event)) {
      return;
    }

    if (event.code === 'Escape') {
      this.releaseGameCapture();
      return;
    }

    if (shouldPreventKeyDefault(event.code)) {
      event.preventDefault();
    }

    const wasHeld = this.keys.has(event.code);
    this.keys.add(event.code);

    if (wasHeld) {
      return;
    }

    if (event.code === 'Space') {
      this.jumpPressed = true;
    } else if (event.code === 'KeyE') {
      this.weaponNext = true;
    } else if (event.code === 'KeyQ') {
      this.weaponPrevious = true;
    } else {
      this.weaponSlot = WEAPON_SLOT_KEYS.get(event.code) ?? this.weaponSlot;
    }
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    if (shouldIgnoreKeyboardEvent(event)) {
      return;
    }

    this.keys.delete(event.code);
  };

  private handleMouseDown = (event: MouseEvent) => {
    this.beginMouseButton(event);
  };

  private handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      return;
    }

    this.beginMouseButton(event);
  };

  private beginMouseButton(event: MouseEvent | PointerEvent) {
    this.domElement.focus({ preventScroll: true });

    if (event.button === PRIMARY_MOUSE_BUTTON || event.button === SECONDARY_MOUSE_BUTTON) {
      event.preventDefault();
    }

    if (this.shouldUsePrimaryClickToAcquire(event.button)) {
      this.hasAttemptedGameCapture = true;
      this.suppressPrimaryButtonUntilRelease = true;
      this.mouseButtons.delete(PRIMARY_MOUSE_BUTTON);
      this.isDragging = false;
      this.schedulePrimaryAcquireSuppressFallback();
      void this.requestPointerLock();
      return;
    }

    if (event.button === PRIMARY_MOUSE_BUTTON && this.suppressPrimaryButtonUntilRelease) {
      return;
    }

    const wasHeld = this.mouseButtons.has(event.button);
    this.mouseButtons.add(event.button);

    if (event.button !== PRIMARY_MOUSE_BUTTON || wasHeld) {
      return;
    }

    this.isDragging = true;
    this.options.onAttackPressed?.();
    void this.requestPointerLock();
  }

  private handleDocumentPointerDown = (event: PointerEvent) => {
    if (event.composedPath().includes(this.domElement)) {
      return;
    }

    this.releaseGameCapture();
  };

  private handleMouseUp = (event: MouseEvent) => {
    const wasHeld = this.mouseButtons.has(event.button);

    this.mouseButtons.delete(event.button);

    if (event.button === PRIMARY_MOUSE_BUTTON) {
      this.clearPrimaryAcquireSuppression();
      this.isDragging = false;

      if (wasHeld) {
        this.options.onAttackReleased?.();
      }
    }
  };

  private handleMouseMove = (event: MouseEvent) => {
    if (!this.isPointerLocked && !this.isDragging) {
      return;
    }

    this.lookX += event.movementX;
    this.lookY += event.movementY;
  };

  private handleContextMenu = (event: MouseEvent) => {
    event.preventDefault();
  };

  private handlePointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.domElement;

    if (!this.isPointerLocked) {
      this.releaseInputState();
    }
  };

  private handleBlur = () => {
    this.releaseGameCapture();
  };

  private releaseGameCapture() {
    if (document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }

    this.releaseInputState();
  }

  private releaseInputState() {
    const hadAttack = this.mouseButtons.has(0);

    this.keys.clear();
    this.mouseButtons.clear();
    this.hasAttemptedGameCapture = false;
    this.isDragging = false;
    this.lookX = 0;
    this.lookY = 0;
    this.jumpPressed = false;
    this.weaponNext = false;
    this.weaponPrevious = false;
    this.weaponSlot = null;
    this.scrollSnapInput?.consumeSteps();

    if (hadAttack) {
      this.options.onAttackReleased?.();
    }

    this.clearPrimaryAcquireSuppression();
  }

  private shouldUsePrimaryClickToAcquire(button: number) {
    return button === PRIMARY_MOUSE_BUTTON && !this.isPointerLocked && !this.hasAttemptedGameCapture;
  }

  private schedulePrimaryAcquireSuppressFallback() {
    window.clearTimeout(this.primaryAcquireSuppressTimeout);
    this.primaryAcquireSuppressTimeout = window.setTimeout(() => {
      this.suppressPrimaryButtonUntilRelease = false;
      this.primaryAcquireSuppressTimeout = 0;
    }, PRIMARY_ACQUIRE_SUPPRESS_MS);
  }

  private clearPrimaryAcquireSuppression() {
    this.suppressPrimaryButtonUntilRelease = false;
    window.clearTimeout(this.primaryAcquireSuppressTimeout);
    this.primaryAcquireSuppressTimeout = 0;
  }

  private async requestPointerLock() {
    if (!this.domElement.requestPointerLock || this.isPointerLocked) {
      return;
    }

    try {
      await this.domElement.requestPointerLock();
    } catch {
      // Embedded browser surfaces may reject pointer lock; drag-look still works.
    }
  }
}

function shouldIgnoreKeyboardEvent(event: KeyboardEvent) {
  return isEditableEvent(event) || isTheatreStudioEvent(event);
}

function isEditableEvent(event: Event) {
  if (eventTargetHasEditableElement(event.target) || eventPathHasEditableElement(event)) {
    return true;
  }

  const activeElement = getDeepActiveElement();

  return activeElement !== null && eventTargetHasEditableElement(activeElement);
}

function eventTargetHasEditableElement(target: EventTarget | null) {
  return target instanceof Element && isEditableElement(target);
}

function eventPathHasEditableElement(event: Event) {
  return event.composedPath().some((target) => target instanceof Element && isEditableElement(target));
}

function isEditableElement(element: Element) {
  return (
    element.closest('input, textarea, select, [contenteditable="true"], [contenteditable="plaintext-only"]') !== null
  );
}

function isTheatreStudioEvent(event: Event) {
  if (eventPathHasTheatreStudioRoot(event)) {
    return true;
  }

  const activeElement = getDeepActiveElement();

  return activeElement !== null && isTheatreStudioElement(activeElement);
}

function eventPathHasTheatreStudioRoot(event: Event) {
  return event.composedPath().some((target) => target instanceof Element && isTheatreStudioElement(target));
}

function isTheatreStudioElement(element: Element) {
  return element.closest('#theatrejs-studio-root, #theatrejs-faux-shadow-root') !== null;
}

function getDeepActiveElement() {
  let activeElement = document.activeElement;

  while (activeElement?.shadowRoot?.activeElement) {
    activeElement = activeElement.shadowRoot.activeElement;
  }

  return activeElement;
}

function shouldPreventKeyDefault(code: string) {
  return (
    MOVEMENT_KEYS.has(code) ||
    SPRINT_KEYS.has(code) ||
    CROUCH_KEYS.has(code) ||
    WEAPON_SLOT_KEYS.has(code) ||
    code === 'Space' ||
    code === 'KeyE' ||
    code === 'KeyQ'
  );
}
