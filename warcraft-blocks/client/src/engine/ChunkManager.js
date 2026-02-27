import { socketManager } from "../network/SocketManager";

const CHUNK_SIZE = 16;

export class ChunkManager {
  constructor({ renderDistance = 3 } = {}) {
    this.renderDistance = renderDistance;
    this.chunks = new Map();
    this.loading = new Set();
    this.lastCenter = { cx: Number.NaN, cz: Number.NaN };
    this.queue = [];
    this.maxLoadsPerFrame = 2;

    socketManager.on("chunk_data", (payload) => {
      const key = this.key(payload.chunk_x, payload.chunk_z);
      this.chunks.set(key, payload);
      this.loading.delete(key);
    });
  }

  resetNetworkState({ clearChunks = false } = {}) {
    this.loading.clear();
    this.queue.length = 0;
    this.lastCenter = { cx: Number.NaN, cz: Number.NaN };
    if (clearChunks) {
      this.chunks.clear();
    }
  }

  key(cx, cz) {
    return `${cx},${cz}`;
  }

  worldToChunk(x, z) {
    return {
      cx: Math.floor(x / CHUNK_SIZE),
      cz: Math.floor(z / CHUNK_SIZE)
    };
  }

  getChunk(cx, cz) {
    return this.chunks.get(this.key(cx, cz));
  }

  setChunk(payload) {
    this.chunks.set(this.key(payload.chunk_x, payload.chunk_z), payload);
  }

  unloadFarChunks(centerCx, centerCz) {
    const maxDist = this.renderDistance + 1;
    for (const key of this.chunks.keys()) {
      const [cx, cz] = key.split(",").map(Number);
      const dx = Math.abs(cx - centerCx);
      const dz = Math.abs(cz - centerCz);
      if (dx > maxDist || dz > maxDist) {
        this.chunks.delete(key);
      }
    }
  }

  buildWantedSet(centerCx, centerCz) {
    const wanted = [];
    for (let dz = -this.renderDistance; dz <= this.renderDistance; dz++) {
      for (let dx = -this.renderDistance; dx <= this.renderDistance; dx++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const dist2 = dx * dx + dz * dz;
        wanted.push({ cx, cz, dist2 });
      }
    }
    wanted.sort((a, b) => a.dist2 - b.dist2);
    return wanted;
  }

  updateAroundPlayer(position) {
    const { cx, cz } = this.worldToChunk(position.x, position.z);
    if (cx === this.lastCenter.cx && cz === this.lastCenter.cz) {
      this.processQueue();
      return;
    }
    this.lastCenter = { cx, cz };

    const wanted = this.buildWantedSet(cx, cz);
    for (const c of wanted) {
      const key = this.key(c.cx, c.cz);
      if (!this.chunks.has(key) && !this.loading.has(key)) {
        this.loading.add(key);
        this.queue.push(c);
      }
    }

    this.unloadFarChunks(cx, cz);
    this.processQueue();
  }

  processQueue() {
    let count = 0;
    while (this.queue.length > 0 && count < this.maxLoadsPerFrame) {
      const { cx, cz } = this.queue.shift();
      socketManager.requestChunk(cx, cz);
      count++;
    }
  }

  allChunks() {
    return Array.from(this.chunks.values());
  }
}