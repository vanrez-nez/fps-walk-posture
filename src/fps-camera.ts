import * as THREE from 'three';

const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);

export type FpsCameraOptions = {
  domElement: HTMLElement;
  height?: number;
  lookSensitivity?: number;
  startPosition?: THREE.Vector3;
  sprintSpeed?: number;
  walkSpeed?: number;
};

export class FpsCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly object = new THREE.Object3D();

  private readonly domElement: HTMLElement;
  private readonly forward = new THREE.Vector3();
  private readonly keys = new Set<string>();
  private readonly moveDirection = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  private isDragging = false;
  private isPointerLocked = false;

  private readonly height: number;
  private readonly lookSensitivity: number;
  private readonly sprintSpeed: number;
  private readonly walkSpeed: number;

  constructor(options: FpsCameraOptions) {
    this.domElement = options.domElement;
    this.height = options.height ?? 1.7;
    this.lookSensitivity = options.lookSensitivity ?? 0.002;
    this.sprintSpeed = options.sprintSpeed ?? 9;
    this.walkSpeed = options.walkSpeed ?? 5.5;

    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 5000);
    this.camera.rotation.order = 'YXZ';

    this.object.position.copy(options.startPosition ?? new THREE.Vector3(0, this.height, 8));
    this.object.add(this.camera);

    this.bindEvents();
  }

  dispose() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.removeEventListener('mousedown', this.handleMouseDown);
  }

  lookAt(target: THREE.Vector3) {
    const offset = target.clone().sub(this.object.position);
    const horizontalDistance = Math.hypot(offset.x, offset.z);

    this.object.rotation.y = Math.atan2(-offset.x, -offset.z);
    this.camera.rotation.x = THREE.MathUtils.clamp(
      Math.atan2(offset.y, horizontalDistance),
      -Math.PI / 2 + 0.02,
      Math.PI / 2 - 0.02,
    );
    this.camera.updateProjectionMatrix();
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  update(delta: number) {
    const forwardAmount = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
    const rightAmount = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));

    this.moveDirection.set(rightAmount, 0, forwardAmount);

    if (this.moveDirection.lengthSq() === 0) {
      return;
    }

    this.moveDirection.normalize();

    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? this.sprintSpeed : this.walkSpeed;
    const yaw = this.object.rotation.y;

    this.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));

    this.object.position.addScaledVector(this.forward, this.moveDirection.z * speed * delta);
    this.object.position.addScaledVector(this.right, this.moveDirection.x * speed * delta);
    this.object.position.y = this.height;
  }

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    this.domElement.addEventListener('mousedown', this.handleMouseDown);
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    if (MOVEMENT_KEYS.has(event.code)) {
      event.preventDefault();
    }

    this.keys.add(event.code);
  };

  private handleKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
  };

  private handleMouseDown = (event: MouseEvent) => {
    if (event.button !== 0) {
      return;
    }

    this.isDragging = true;
    void this.requestPointerLock();
  };

  private handleMouseUp = () => {
    this.isDragging = false;
  };

  private handleMouseMove = (event: MouseEvent) => {
    if (!this.isPointerLocked && !this.isDragging) {
      return;
    }

    this.rotate(event.movementX, event.movementY);
  };

  private handlePointerLockChange = () => {
    this.isPointerLocked = document.pointerLockElement === this.domElement;
  };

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

  private rotate(movementX: number, movementY: number) {
    this.object.rotation.y -= movementX * this.lookSensitivity;
    this.camera.rotation.x = THREE.MathUtils.clamp(
      this.camera.rotation.x - movementY * this.lookSensitivity,
      -Math.PI / 2 + 0.02,
      Math.PI / 2 - 0.02,
    );
  }
}

