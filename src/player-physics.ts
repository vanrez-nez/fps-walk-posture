import * as THREE from 'three';
import type { InputSnapshot } from './input';
import type { Terrain, TerrainGroundHit } from './terrain';

const BOB_IDLE_RETURN_RATE = 8;
const BOB_PHASE_RATE = 1.7;
const BOB_SPEED_THRESHOLD = 0.1;
const GROUND_SNAP_DISTANCE = 0.08;
const LANDING_IMPULSE_DECAY = 8;
const MIN_BOB_FADE = 0.001;
const MIN_HORIZONTAL_SPEED = 0.01;
const TAU = Math.PI * 2;

export type PlayerPhysicsOptions = {
  startPosition?: THREE.Vector3;
  height?: number;
  walkSpeed?: number;
  sprintSpeed?: number;
  groundAcceleration?: number;
  airAcceleration?: number;
  groundFriction?: number;
  stopFrictionMultiplier?: number;
  gravity?: number;
  jumpSpeed?: number;
};

export type PlayerFrameState = {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  acceleration: THREE.Vector3;
  grounded: boolean;
  jumped: boolean;
  horizontalSpeed: number;
  bobPhase: number;
  bobFade: number;
  bobSin: number;
  stepOffset: number;
  landingImpulse: number;
};

export class PlayerPhysics {
  private readonly acceleration = new THREE.Vector3();
  private readonly endPosition = new THREE.Vector3();
  private readonly feetPosition = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly groundHit: TerrainGroundHit;
  private readonly position: THREE.Vector3;
  private readonly previousVelocity = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly wishDirection = new THREE.Vector3();

  private readonly airAcceleration: number;
  private readonly gravity: number;
  private readonly groundAcceleration: number;
  private readonly groundFriction: number;
  private readonly height: number;
  private readonly jumpSpeed: number;
  private readonly sprintSpeed: number;
  private readonly stopFrictionMultiplier: number;
  private readonly walkSpeed: number;

  private bobPhase = 0;
  private bobFade = 0;
  private bobSin = 0;
  private grounded = true;
  private horizontalSpeed = 0;
  private jumped = false;
  private landingImpulse = 0;
  private stepOffset = 0;

  constructor(options: PlayerPhysicsOptions = {}) {
    this.height = options.height ?? 1.7;
    this.walkSpeed = options.walkSpeed ?? 5.5;
    this.sprintSpeed = options.sprintSpeed ?? 9;
    this.groundAcceleration = options.groundAcceleration ?? 10;
    this.airAcceleration = options.airAcceleration ?? 1;
    this.groundFriction = options.groundFriction ?? 6;
    this.stopFrictionMultiplier = options.stopFrictionMultiplier ?? 2.5;
    this.gravity = options.gravity ?? 22;
    this.jumpSpeed = options.jumpSpeed ?? 7;
    this.position = (options.startPosition ?? new THREE.Vector3(0, this.height, 8)).clone();
    this.groundHit = createGroundHit();
  }

  update(delta: number, input: InputSnapshot, terrain: Terrain, yaw: number): PlayerFrameState {
    this.previousVelocity.copy(this.velocity);
    this.jumped = false;
    this.landingImpulse = Math.max(0, this.landingImpulse - LANDING_IMPULSE_DECAY * delta);

    const wasGrounded = this.grounded;
    const ground = this.queryGround(terrain);

    if (ground.grounded && this.velocity.y <= 0) {
      this.grounded = true;
      this.position.y = ground.height + this.height;
      this.velocity.y = 0;
    } else {
      this.grounded = false;
    }

    this.buildWishDirection(input, yaw);
    const wishVectorLength = this.wishDirection.length();
    const wishSpeed = this.cmdScale(input, input.sprintHeld ? this.sprintSpeed : this.walkSpeed) * wishVectorLength;

    if (wishVectorLength > 0) {
      this.wishDirection.multiplyScalar(1 / wishVectorLength);
    }

    if (input.jumpPressed && this.grounded) {
      this.velocity.y = this.jumpSpeed;
      this.grounded = false;
      this.jumped = true;
    }

    if (this.grounded) {
      this.velocity.y = 0;
      this.accelerate(this.wishDirection, wishSpeed, this.groundAcceleration, delta);
      this.applyDirectionalFriction(wishVectorLength > 0, delta);
    } else {
      this.velocity.y -= this.gravity * delta;
      this.accelerate(this.wishDirection, wishSpeed, this.airAcceleration, delta);
    }

    this.endPosition.copy(this.position).addScaledVector(this.velocity, delta);
    const trace = terrain.tracePlayerMovement(this.position, this.endPosition);
    this.position.copy(trace.position);

    const landingGround = this.queryGround(terrain);
    if (landingGround.grounded && this.velocity.y <= 0) {
      if (!wasGrounded) {
        this.landingImpulse = Math.min(Math.abs(this.previousVelocity.y) / this.jumpSpeed, 1);
      }

      this.grounded = true;
      this.position.y = landingGround.height + this.height;
      this.velocity.y = 0;
    }

    this.updateDerivedFrame(delta);

    return this.getFrameState();
  }

  getFrameState(target = createPlayerFrameState()): PlayerFrameState {
    target.position.copy(this.position);
    target.velocity.copy(this.velocity);
    target.acceleration.copy(this.acceleration);
    target.grounded = this.grounded;
    target.jumped = this.jumped;
    target.horizontalSpeed = this.horizontalSpeed;
    target.bobPhase = this.bobPhase;
    target.bobFade = this.bobFade;
    target.bobSin = this.bobSin;
    target.stepOffset = this.stepOffset;
    target.landingImpulse = this.landingImpulse;

    return target;
  }

  private queryGround(terrain: Terrain) {
    this.feetPosition.copy(this.position);
    this.feetPosition.y -= this.height;

    return terrain.getGroundHit(this.feetPosition, GROUND_SNAP_DISTANCE, this.groundHit);
  }

  private buildWishDirection(input: InputSnapshot, yaw: number) {
    this.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw));

    this.wishDirection
      .copy(this.right)
      .multiplyScalar(input.moveX)
      .addScaledVector(this.forward, input.moveZ);
  }

  private cmdScale(input: InputSnapshot, targetSpeed: number) {
    const maxAxis = Math.max(Math.abs(input.moveX), Math.abs(input.moveZ));
    const totalLength = Math.hypot(input.moveX, input.moveZ);

    if (totalLength === 0) {
      return 0;
    }

    return (targetSpeed * maxAxis) / totalLength;
  }

  private accelerate(wishDir: THREE.Vector3, wishSpeed: number, accel: number, delta: number) {
    if (wishSpeed === 0) {
      return;
    }

    const currentSpeed = this.velocity.dot(wishDir);
    const accelSpeed = accel * delta * (wishSpeed - currentSpeed);

    this.velocity.addScaledVector(wishDir, accelSpeed);
  }

  private applyDirectionalFriction(hasWishDirection: boolean, delta: number) {
    this.forward.set(this.velocity.x, 0, this.velocity.z);

    if (this.forward.lengthSq() === 0) {
      return;
    }

    const friction = this.groundFriction * (hasWishDirection ? 1 : this.stopFrictionMultiplier);
    const dropScale = Math.min(friction * delta, 1);

    if (hasWishDirection) {
      this.right.copy(this.wishDirection).multiplyScalar(this.forward.dot(this.wishDirection));
      this.forward.sub(this.right);
    }

    this.velocity.x -= this.forward.x * dropScale;
    this.velocity.z -= this.forward.z * dropScale;

    if (Math.hypot(this.velocity.x, this.velocity.z) < MIN_HORIZONTAL_SPEED) {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }
  }

  private updateDerivedFrame(delta: number) {
    const safeDelta = Math.max(delta, Number.EPSILON);

    this.acceleration.copy(this.velocity).sub(this.previousVelocity).multiplyScalar(1 / safeDelta);
    this.horizontalSpeed = Math.hypot(this.velocity.x, this.velocity.z);

    if (this.grounded && this.horizontalSpeed > BOB_SPEED_THRESHOLD) {
      this.bobPhase = wrapPhase(this.bobPhase + this.horizontalSpeed * BOB_PHASE_RATE * delta);
      this.bobFade = 1;
    } else {
      this.bobFade = THREE.MathUtils.lerp(this.bobFade, 0, Math.min(BOB_IDLE_RETURN_RATE * delta, 1));

      if (this.bobFade < MIN_BOB_FADE) {
        this.bobFade = 0;
        this.bobPhase = 0;
      }
    }

    this.bobSin = Math.abs(Math.sin(this.bobPhase)) * this.bobFade;
    this.stepOffset = this.grounded ? this.bobSin * Math.min(this.horizontalSpeed / this.sprintSpeed, 1) : 0;
  }
}

function createGroundHit(): TerrainGroundHit {
  return {
    grounded: false,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
    height: 0,
    materialFlags: {
      slick: false,
    },
  };
}

function createPlayerFrameState(): PlayerFrameState {
  return {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    acceleration: new THREE.Vector3(),
    grounded: false,
    jumped: false,
    horizontalSpeed: 0,
    bobPhase: 0,
    bobFade: 0,
    bobSin: 0,
    stepOffset: 0,
    landingImpulse: 0,
  };
}

function wrapPhase(value: number) {
  return ((value % TAU) + TAU) % TAU;
}
