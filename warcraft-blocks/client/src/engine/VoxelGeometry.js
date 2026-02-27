import * as THREE from "three";
import { BLOCK_BY_ID, BLOCKS, getBlockById } from "./BlockRegistry";

const AXES = ["x", "y", "z"];

function getVoxel(blocks, x, y, z) {
  if (x < 0 || x >= 16 || y < 0 || y >= 256 || z < 0 || z >= 16) return BLOCKS.AIR.id;
  return blocks[x][y][z];
}

function pushQuad(target, v0, v1, v2, v3, normal, color) {
  const base = target.positions.length / 3;

  target.positions.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], v2[0], v2[1], v2[2], v3[0], v3[1], v3[2]);

  for (let i = 0; i < 4; i++) {
    target.normals.push(normal[0], normal[1], normal[2]);
    target.colors.push(color.r, color.g, color.b);
  }

  target.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function createTarget() {
  return {
    positions: [],
    normals: [],
    colors: [],
    indices: []
  };
}

function makeGeometry(target) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(target.positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(target.normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(target.colors, 3));
  geometry.setIndex(target.indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Greedy meshing 3D para reduzir triângulos de chunks voxel.
 * Retorna geometria separada em grupos para side/top shading simplificado.
 */
export function buildChunkGeometryGreedy(blocks, chunkX = 0, chunkZ = 0) {
  const sideTarget = createTarget();
  const topTarget = createTarget();
  const waterTarget = createTarget();

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;

    const dims = [16, 256, 16];
    const x = [0, 0, 0];
    const q = [0, 0, 0];
    q[d] = 1;

    const mask = new Array(dims[u] * dims[v]);

    for (x[d] = -1; x[d] < dims[d]; ) {
      let n = 0;

      for (x[v] = 0; x[v] < dims[v]; x[v]++) {
        for (x[u] = 0; x[u] < dims[u]; x[u]++) {
          const a = x[d] >= 0 ? getVoxel(blocks, x[0], x[1], x[2]) : BLOCKS.AIR.id;
          const b = x[d] < dims[d] - 1 ? getVoxel(blocks, x[0] + q[0], x[1] + q[1], x[2] + q[2]) : BLOCKS.AIR.id;

          const aSolid = a !== BLOCKS.AIR.id;
          const bSolid = b !== BLOCKS.AIR.id;

          if (aSolid === bSolid) {
            mask[n++] = null;
          } else if (aSolid) {
            mask[n++] = { blockId: a, backFace: false };
          } else {
            mask[n++] = { blockId: b, backFace: true };
          }
        }
      }

      x[d]++;

      n = 0;
      for (let j = 0; j < dims[v]; j++) {
        for (let i = 0; i < dims[u]; ) {
          const cell = mask[n];
          if (!cell) {
            i++;
            n++;
            continue;
          }

          let w;
          for (w = 1; i + w < dims[u] && mask[n + w] && mask[n + w].blockId === cell.blockId && mask[n + w].backFace === cell.backFace; w++);

          let h;
          outer: for (h = 1; j + h < dims[v]; h++) {
            for (let k = 0; k < w; k++) {
              const next = mask[n + k + h * dims[u]];
              if (!next || next.blockId !== cell.blockId || next.backFace !== cell.backFace) {
                break outer;
              }
            }
          }

          x[u] = i;
          x[v] = j;

          const du = [0, 0, 0];
          const dv = [0, 0, 0];
          du[u] = w;
          dv[v] = h;

          const block = BLOCK_BY_ID[cell.blockId] ?? BLOCKS.AIR;
          if (block.id !== BLOCKS.AIR.id) {
            const isWater = block.id === BLOCKS.WATER.id;
            const base = [x[0], x[1], x[2]];
            const p0 = [base[0], base[1], base[2]];
            const p1 = [base[0] + du[0], base[1] + du[1], base[2] + du[2]];
            const p2 = [base[0] + du[0] + dv[0], base[1] + du[1] + dv[1], base[2] + du[2] + dv[2]];
            const p3 = [base[0] + dv[0], base[1] + dv[1], base[2] + dv[2]];

            const worldOffsetX = chunkX * 16;
            const worldOffsetZ = chunkZ * 16;
            for (const p of [p0, p1, p2, p3]) {
              p[0] += worldOffsetX;
              p[2] += worldOffsetZ;
            }

            let normal = [0, 0, 0];
            normal[d] = cell.backFace ? -1 : 1;

            const isTopFace = d === 1 && normal[1] === 1 && block.topColor;
            const colorHex = isTopFace ? block.topColor : block.color;
            const color = new THREE.Color(colorHex ?? "#ffffff");

            const target = isWater ? waterTarget : isTopFace ? topTarget : sideTarget;

            // Água levemente rebaixada para dar acabamento visual melhor no litoral
            if (isWater && d === 1 && normal[1] === 1) {
              p0[1] -= 0.08;
              p1[1] -= 0.08;
              p2[1] -= 0.08;
              p3[1] -= 0.08;
            }

            if (!cell.backFace) {
              pushQuad(target, p0, p1, p2, p3, normal, color);
            } else {
              pushQuad(target, p3, p2, p1, p0, normal, color);
            }
          }

          for (let l = 0; l < h; l++) {
            for (let k = 0; k < w; k++) {
              mask[n + k + l * dims[u]] = null;
            }
          }

          i += w;
          n += w;
        }
      }
    }
  }

  const sideGeometry = makeGeometry(sideTarget);
  const topGeometry = makeGeometry(topTarget);
  const waterGeometry = makeGeometry(waterTarget);

  return { sideGeometry, topGeometry, waterGeometry };
}

export function createChunkMaterials() {
  return {
    side: new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.92,
      metalness: 0.04
    }),
    top: new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.86,
      metalness: 0.02
    }),
    water: new THREE.MeshPhongMaterial({
      color: "#42a5f5",
      transparent: true,
      opacity: 0.68,
      shininess: 90,
      specular: new THREE.Color("#b3e5fc"),
      depthWrite: false,
      side: THREE.DoubleSide
    })
  };
}

export function createOutlineMaterial() {
  return new THREE.MeshBasicMaterial({
    color: 0x000000,
    side: THREE.BackSide
  });
}

export function flattenChunkData(npLikeChunk) {
  if (Array.isArray(npLikeChunk)) return npLikeChunk;
  return npLikeChunk;
}

export function getBlockDef(blockId) {
  return getBlockById(blockId);
}