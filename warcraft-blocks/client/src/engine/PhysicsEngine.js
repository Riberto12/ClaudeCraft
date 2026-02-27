import { BLOCKS, isBlockSolid } from "./BlockRegistry";

const PLAYER_WIDTH = 0.6;
const PLAYER_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.2;
const GRAVITY = 28;
const JUMP_VELOCITY = 11.5;
const WALK_SPEED = 6.2;
const SPRINT_SPEED = 10.4;
const CROUCH_SPEED = 3.8;
const AIR_CONTROL = 0.42;
const GROUND_ACCEL = 28;
const AIR_ACCEL = 11;
const GROUND_FRICTION = 10.5;
const AIR_FRICTION = 1.4;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getChunkAt(world, wx, wz) {
  const cx = Math.floor(wx / 16);
  const cz = Math.floor(wz / 16);
  return world.getChunk(cx, cz);
}

function sampleBlock(world, x, y, z) {
  const wy = Math.floor(y);
  if (wy < 0 || wy > 255) return BLOCKS.STONE.id;

  const wx = Math.floor(x);
  const wz = Math.floor(z);

  const chunk = getChunkAt(world, wx, wz);
  if (!chunk) return BLOCKS.AIR.id;

  const lx = ((wx % 16) + 16) % 16;
  const lz = ((wz % 16) + 16) % 16;

  return chunk.blocks?.[lx]?.[wy]?.[lz] ?? BLOCKS.AIR.id;
}

function intersectsSolid(world, x, y, z, height) {
  const minX = x - PLAYER_WIDTH / 2;
  const maxX = x + PLAYER_WIDTH / 2;
  const minY = y;
  const maxY = y + height;
  const minZ = z - PLAYER_WIDTH / 2;
  const maxZ = z + PLAYER_WIDTH / 2;

  const sx0 = Math.floor(minX);
  const sx1 = Math.floor(maxX);
  const sy0 = Math.floor(minY);
  const sy1 = Math.floor(maxY);
  const sz0 = Math.floor(minZ);
  const sz1 = Math.floor(maxZ);

  for (let sx = sx0; sx <= sx1; sx++) {
    for (let sy = sy0; sy <= sy1; sy++) {
      for (let sz = sz0; sz <= sz1; sz++) {
        const id = sampleBlock(world, sx + 0.001, sy + 0.001, sz + 0.001);
        if (isBlockSolid(id)) return true;
      }
    }
  }

  return false;
}

export class PhysicsEngine {
  constructor() {
    this.velocity = { x: 0, y: 0, z: 0 };
    this.onGround = false;
    this.currentHeight = PLAYER_HEIGHT;
  }

  getMoveSpeed({ sprint, crouch }) {
    if (crouch) return CROUCH_SPEED;
    if (sprint) return SPRINT_SPEED;
    return WALK_SPEED;
  }

  update(player, input, dt, world) {
    const dtSafe = clamp(dt, 0, 0.033);
    const targetHeight = input.crouch ? CROUCH_HEIGHT : PLAYER_HEIGHT;
    this.currentHeight += (targetHeight - this.currentHeight) * Math.min(1, dtSafe * 18);

    const yaw = player.rotation.yaw;
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    let wishX = 0;
    let wishZ = 0;

    if (input.forward) {
      wishX += fwdX;
      wishZ += fwdZ;
    }
    if (input.backward) {
      wishX -= fwdX;
      wishZ -= fwdZ;
    }
    if (input.left) {
      wishX -= rightX;
      wishZ -= rightZ;
    }
    if (input.right) {
      wishX += rightX;
      wishZ += rightZ;
    }

    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.0001) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const speed = this.getMoveSpeed({ sprint: input.sprint, crouch: input.crouch });
    const accel = this.onGround ? GROUND_ACCEL : AIR_ACCEL;
    const control = this.onGround ? 1 : AIR_CONTROL;
    const friction = this.onGround ? GROUND_FRICTION : AIR_FRICTION;

    this.velocity.x += (wishX * speed * control - this.velocity.x) * Math.min(1, accel * dtSafe);
    this.velocity.z += (wishZ * speed * control - this.velocity.z) * Math.min(1, accel * dtSafe);

    if (wishLen < 0.0001) {
      const damp = Math.max(0, 1 - friction * dtSafe);
      this.velocity.x *= damp;
      this.velocity.z *= damp;
    }

    if (this.onGround && input.jump) {
      this.velocity.y = JUMP_VELOCITY;
      this.onGround = false;
    }

    this.velocity.y -= GRAVITY * dtSafe;

    const pos = { ...player.position };

    const stepX = this.velocity.x * dtSafe;
    const nx = pos.x + stepX;
    if (!intersectsSolid(world, nx, pos.y, pos.z, this.currentHeight)) {
      pos.x = nx;
    } else {
      this.velocity.x = 0;
    }

    const stepZ = this.velocity.z * dtSafe;
    const nz = pos.z + stepZ;
    if (!intersectsSolid(world, pos.x, pos.y, nz, this.currentHeight)) {
      pos.z = nz;
    } else {
      this.velocity.z = 0;
    }

    const stepY = this.velocity.y * dtSafe;
    const ny = pos.y + stepY;
    if (!intersectsSolid(world, pos.x, ny, pos.z, this.currentHeight)) {
      pos.y = ny;
      this.onGround = false;
    } else {
      if (this.velocity.y < 0) this.onGround = true;
      this.velocity.y = 0;
    }

    if (pos.y < 3) {
      pos.y = 90;
      this.velocity.y = 0;
      this.onGround = false;
    }

    return {
      position: pos,
      velocity: { ...this.velocity },
      onGround: this.onGround,
      colliderHeight: this.currentHeight
    };
  }
}