import * as THREE from "three";
import { socketManager } from "../network/SocketManager";
import { worldRuntime, createExplosion } from "../engine/World";

const tracerPool = [];

export function getWeaponProfile(key) {
  switch (key) {
    case "AK47":
      return { damage: 34, range: 220, spread: 0.012, pellets: 1, explosive: false };
    case "M4A1":
      return { damage: 24, range: 200, spread: 0.008, pellets: 1, explosive: false };
    case "SNIPER":
      return { damage: 120, range: 320, spread: 0.001, pellets: 1, explosive: false };
    case "RPG":
      return { damage: 150, range: 140, spread: 0.004, pellets: 1, explosive: true, radius: 5 };
    case "PISTOL":
      return { damage: 18, range: 150, spread: 0.01, pellets: 1, explosive: false };
    case "KNIFE":
      return { damage: 100, range: 2.6, spread: 0, pellets: 1, explosive: false };
    default:
      return { damage: 20, range: 120, spread: 0.015, pellets: 1, explosive: false };
  }
}

function jitterDirection(dir, spread) {
  const d = dir.clone();
  d.x += (Math.random() - 0.5) * spread;
  d.y += (Math.random() - 0.5) * spread;
  d.z += (Math.random() - 0.5) * spread;
  return d.normalize();
}

function stepRay(origin, direction, range, cb) {
  const step = 0.35;
  const p = origin.clone();
  for (let traveled = 0; traveled <= range; traveled += step) {
    p.addScaledVector(direction, step);
    const hit = cb(p);
    if (hit) return { point: p.clone(), hit };
  }
  return { point: origin.clone().addScaledVector(direction, range), hit: null };
}

function sampleWorldBlock(x, y, z) {
  const cx = Math.floor(x / 16);
  const cz = Math.floor(z / 16);
  const chunk = worldRuntime.getChunk(cx, cz);
  if (!chunk) return 0;
  const lx = ((Math.floor(x) % 16) + 16) % 16;
  const lz = ((Math.floor(z) % 16) + 16) % 16;
  const ly = Math.floor(y);
  return chunk.blocks?.[lx]?.[ly]?.[lz] ?? 0;
}

export function shootHitscan({
  weapon,
  origin,
  direction,
  localPlayerId,
  remotePlayers = {},
  onTracer
}) {
  const profile = getWeaponProfile(weapon);
  const dir = jitterDirection(direction, profile.spread);

  const result = stepRay(origin, dir, profile.range, (point) => {
    const id = sampleWorldBlock(point.x, point.y, point.z);
    if (id !== 0) return { type: "block", blockId: id };

    for (const p of Object.values(remotePlayers)) {
      if (!p?.alive || !p?.position || p.id === localPlayerId) continue;
      const dx = point.x - p.position.x;
      const dy = point.y - (p.position.y + 0.9);
      const dz = point.z - p.position.z;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 1.0 && Math.abs(dz) < 0.5) {
        return { type: "player", playerId: p.id };
      }
    }

    return null;
  });

  if (result.hit?.type === "player") {
    socketManager.sendHit({
      target_id: result.hit.playerId,
      weapon,
      damage: profile.damage,
      position: { x: result.point.x, y: result.point.y, z: result.point.z }
    });
  }

  if (profile.explosive) {
    createExplosion(
      { x: Math.floor(result.point.x), y: Math.floor(result.point.y), z: Math.floor(result.point.z) },
      profile.radius ?? 5
    );
  }

  socketManager.sendShoot({
    weapon,
    origin: { x: origin.x, y: origin.y, z: origin.z },
    direction: { x: dir.x, y: dir.y, z: dir.z }
  });

  const tracer = {
    from: origin.clone(),
    to: result.point.clone(),
    ttl: weapon === "SNIPER" ? 0.14 : 0.09,
    color: weapon === "SNIPER" ? "#dff3ff" : weapon === "RPG" ? "#ffb74d" : "#ffffff"
  };
  tracerPool.push(tracer);

  if (onTracer) onTracer(tracer);

  return {
    hit: result.hit,
    point: result.point.clone(),
    direction: dir.clone()
  };
}

export function updateTracers(dt) {
  for (let i = tracerPool.length - 1; i >= 0; i--) {
    tracerPool[i].ttl -= dt;
    if (tracerPool[i].ttl <= 0) {
      tracerPool.splice(i, 1);
    }
  }
  return tracerPool;
}