import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ChunkManager } from "./ChunkManager";
import {
  buildChunkGeometryGreedy,
  createChunkMaterials
} from "./VoxelGeometry";
import { BLOCKS, getBlockById } from "./BlockRegistry";
import { useGameStore } from "../store/gameStore";
import { socketManager } from "../network/SocketManager";

const WORLD_INSTANCE = {
  manager: new ChunkManager({ renderDistance: 3 }),
  getChunk(cx, cz) {
    return this.manager.getChunk(cx, cz);
  }
};

const geomCache = new Map();

function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

function rebuildChunkMesh(chunk) {
  const key = chunkKey(chunk.chunk_x, chunk.chunk_z);

  const prev = geomCache.get(key);
  if (prev) {
    prev.sideGeometry.dispose();
    prev.topGeometry.dispose();
  }

  const { sideGeometry, topGeometry, waterGeometry } = buildChunkGeometryGreedy(
    chunk.blocks,
    chunk.chunk_x,
    chunk.chunk_z
  );
  geomCache.set(key, {
    sideGeometry,
    topGeometry,
    waterGeometry
  });
}

function worldToChunkLocal(x, y, z) {
  const cx = Math.floor(x / 16);
  const cz = Math.floor(z / 16);
  const lx = ((Math.floor(x) % 16) + 16) % 16;
  const lz = ((Math.floor(z) % 16) + 16) % 16;
  const ly = Math.floor(y);
  return { cx, cz, lx, ly, lz };
}

function setBlockWorld(x, y, z, blockId) {
  const { cx, cz, lx, ly, lz } = worldToChunkLocal(x, y, z);
  if (ly < 0 || ly > 255) return false;
  const chunk = WORLD_INSTANCE.getChunk(cx, cz);
  if (!chunk || !chunk.blocks?.[lx]?.[ly]) return false;

  chunk.blocks[lx][ly][lz] = blockId;
  rebuildChunkMesh(chunk);
  return true;
}

export function createExplosion(origin, radius = 5) {
  const destroyed = [];
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > radius) continue;

        const wx = origin.x + dx;
        const wy = origin.y + dy;
        const wz = origin.z + dz;
        const { cx, cz, lx, ly, lz } = worldToChunkLocal(wx, wy, wz);
        const chunk = WORLD_INSTANCE.getChunk(cx, cz);
        if (!chunk || ly < 0 || ly > 255) continue;

        const id = chunk.blocks?.[lx]?.[ly]?.[lz] ?? BLOCKS.AIR.id;
        if (id === BLOCKS.AIR.id) continue;
        const blockDef = getBlockById(id);
        if (blockDef.destroyable === false) continue;

        if (setBlockWorld(wx, wy, wz, BLOCKS.AIR.id)) {
          destroyed.push({
            pos: { x: wx, y: wy, z: wz },
            blockId: id,
            color: blockDef.color
          });
        }
      }
    }
  }

  if (destroyed.length > 0) {
    socketManager.sendBlocksDestroy(origin, destroyed);
  }
  return destroyed;
}

export function World() {
  const groupRef = useRef();
  const [version, setVersion] = useState(0);

  const playerPos = useGameStore((s) => s.player.position);
  const playerId = useGameStore((s) => s.player.id);
  const hadPlayerIdRef = useRef(false);

  const materials = useMemo(() => createChunkMaterials(), []);

  useEffect(() => {
    const unsubs = [
      socketManager.on("chunk_data", (payload) => {
        WORLD_INSTANCE.manager.setChunk(payload);
        rebuildChunkMesh(payload);
        setVersion((v) => v + 1);
      }),
      socketManager.on("blocks_destroy", (payload) => {
        for (const item of payload.destroyed ?? []) {
          setBlockWorld(item.pos.x, item.pos.y, item.pos.z, BLOCKS.AIR.id);
        }
        setVersion((v) => v + 1);
      })
    ];

    return () => {
      unsubs.forEach((fn) => fn());
      for (const cache of geomCache.values()) {
        cache.sideGeometry.dispose();
        cache.topGeometry.dispose();
        cache.waterGeometry.dispose();
      }
      geomCache.clear();
    };
  }, []);

  useEffect(() => {
    const hasId = Boolean(playerId);

    if (!hasId) {
      hadPlayerIdRef.current = false;
      return;
    }

    if (!hadPlayerIdRef.current) {
      WORLD_INSTANCE.manager.resetNetworkState({ clearChunks: true });
      for (const cache of geomCache.values()) {
        cache.sideGeometry.dispose();
        cache.topGeometry.dispose();
        cache.waterGeometry.dispose();
      }
      geomCache.clear();
      setVersion((v) => v + 1);
      hadPlayerIdRef.current = true;
    }
  }, [playerId]);

  useFrame(() => {
    if (!playerId) return;
    WORLD_INSTANCE.manager.updateAroundPlayer(playerPos);
  });

  const chunks = WORLD_INSTANCE.manager.allChunks();

  return (
    <group ref={groupRef}>
      {chunks.map((chunk) => {
        const key = chunkKey(chunk.chunk_x, chunk.chunk_z);
        const g = geomCache.get(key);
        if (!g) return null;

        return (
          <group key={`${key}:${version}`}>
            <mesh geometry={g.sideGeometry} material={materials.side} frustumCulled />
            <mesh geometry={g.topGeometry} material={materials.top} frustumCulled />
            <mesh geometry={g.waterGeometry} material={materials.water} renderOrder={2} />
          </group>
        );
      })}
    </group>
  );
}

export const worldRuntime = {
  getChunk: (cx, cz) => WORLD_INSTANCE.getChunk(cx, cz),
  setBlock: setBlockWorld,
  createExplosion
};