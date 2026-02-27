from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List
import importlib
import math
import random

CHUNK_SIZE_X = 16
CHUNK_SIZE_Z = 16
CHUNK_HEIGHT = 256
SEA_LEVEL = 62

BLOCK_IDS = {
    "AIR": 0,
    "GRASS": 1,
    "DIRT": 2,
    "STONE": 3,
    "SAND": 4,
    "SNOW": 5,
    "LAVA_ROCK": 6,
    "WOOD": 7,
    "LEAVES": 8,
    "WATER": 9,
    "BUNKER": 10,
    "BARRICADE": 11,
    "EXPLOSIVE": 12,
}

MAPS = {
    "MOUNTAIN_WARFARE": {
        "seed": 1337,
        "description": "Montanhas nevadas com bunkers de pedra",
        "dominant_biome": "SNOW",
        "spawn_a": (10, 120, 10),
        "spawn_b": (240, 120, 240),
        "objectives": [(128, 80, 128)],
    },
    "DESERT_STORM": {
        "seed": 9999,
        "description": "Dunas de areia amarela, oásis ao centro",
        "dominant_biome": "DESERT",
        "spawn_a": (10, 70, 10),
        "spawn_b": (240, 70, 240),
        "objectives": [(128, 65, 128)],
    },
    "JUNGLE_OPS": {
        "seed": 4242,
        "description": "Floresta densa verde, visibilidade reduzida",
        "dominant_biome": "FOREST",
        "spawn_a": (10, 90, 10),
        "spawn_b": (240, 90, 240),
        "objectives": [(80, 75, 128), (128, 75, 80), (176, 75, 128)],
    },
}


def _fallback_pnoise2(
    x: float,
    y: float,
    octaves: int = 1,
    persistence: float = 0.5,
    lacunarity: float = 2.0,
    base: int = 0,
) -> float:
    value = 0.0
    amplitude = 1.0
    frequency = 1.0
    max_amplitude = 0.0

    for octave in range(octaves):
        sx = x * frequency + (base + octave * 31) * 0.001
        sy = y * frequency + (base + octave * 17) * 0.001
        n = math.sin(sx * 12.9898 + sy * 78.233) * 43758.5453
        frac = n - math.floor(n)
        value += (frac * 2.0 - 1.0) * amplitude
        max_amplitude += amplitude
        amplitude *= persistence
        frequency *= lacunarity

    return value / max(max_amplitude, 1e-8)


def _fallback_pnoise3(
    x: float,
    y: float,
    z: float,
    octaves: int = 1,
    persistence: float = 0.5,
    lacunarity: float = 2.0,
    base: int = 0,
) -> float:
    value = 0.0
    amplitude = 1.0
    frequency = 1.0
    max_amplitude = 0.0

    for octave in range(octaves):
        sx = x * frequency + (base + octave * 13) * 0.001
        sy = y * frequency + (base + octave * 29) * 0.001
        sz = z * frequency + (base + octave * 47) * 0.001
        n = math.sin(sx * 12.9898 + sy * 78.233 + sz * 37.719) * 43758.5453
        frac = n - math.floor(n)
        value += (frac * 2.0 - 1.0) * amplitude
        max_amplitude += amplitude
        amplitude *= persistence
        frequency *= lacunarity

    return value / max(max_amplitude, 1e-8)


class _SimpleArray:
    def __init__(self, shape: tuple[int, ...], fill: int = 0) -> None:
        self.shape = shape
        self._data = self._build(shape, fill)

    def _build(self, shape: tuple[int, ...], fill: int):
        if len(shape) == 1:
            return [fill for _ in range(shape[0])]
        return [self._build(shape[1:], fill) for _ in range(shape[0])]

    def __getitem__(self, key):
        if isinstance(key, tuple):
            ref = self._data
            for idx in key:
                ref = ref[idx]
            return ref
        return self._data[key]

    def __setitem__(self, key, value):
        if isinstance(key, tuple):
            ref = self._data
            for idx in key[:-1]:
                ref = ref[idx]
            ref[key[-1]] = value
            return
        self._data[key] = value

    def astype(self, _dtype):
        return self

    def tolist(self):
        return self._data


class _NPCompat:
    uint8 = int

    @staticmethod
    def zeros(shape: tuple[int, ...], dtype=None):
        return _SimpleArray(shape, fill=0)


def _load_noise_functions():
    try:
        noise_mod = importlib.import_module("noise")
        return noise_mod.pnoise2, noise_mod.pnoise3
    except Exception:
        return _fallback_pnoise2, _fallback_pnoise3


def _load_numpy_module():
    try:
        return importlib.import_module("numpy")
    except Exception:
        return _NPCompat


np = _load_numpy_module()
pnoise2, pnoise3 = _load_noise_functions()


@dataclass(slots=True)
class ColumnInfo:
    biome: str
    height: int
    temperature: float
    humidity: float


def classify_biome(temp: float, humidity: float, height: int) -> str:
    if height > 175:
        return "SNOW"
    if temp > 0.52 and humidity < 0.1:
        return "DESERT"
    if temp > 0.2 and humidity > 0.35:
        return "FOREST"
    if temp < -0.25:
        return "TUNDRA"
    if temp > 0.6 and humidity < -0.15:
        return "VOLCANIC"
    if humidity < -0.2 and temp < 0.05:
        return "BATTLEFIELD"
    return "PLAINS"


def _base_height(wx: int, wz: int, seed: int) -> int:
    height = 64.0
    height += pnoise2(wx * 0.010, wz * 0.010, octaves=6, persistence=0.5, lacunarity=2.0, base=seed) * 60
    height += pnoise2(wx * 0.022, wz * 0.022, octaves=2, persistence=0.5, lacunarity=2.2, base=seed + 77) * 10

    mountain_factor = pnoise2(wx * 0.005, wz * 0.005, octaves=3, persistence=0.55, lacunarity=2.0, base=seed + 1)
    if mountain_factor > 0.25:
        height += mountain_factor * 105

    cliff = abs(pnoise2(wx * 0.016, wz * 0.016, octaves=2, base=seed + 202))
    if cliff > 0.45:
        height += cliff * 22

    return int(max(10, min(230, height)))


def _column_info(wx: int, wz: int, seed: int) -> ColumnInfo:
    height = _base_height(wx, wz, seed)
    temp = pnoise2(wx * 0.003, wz * 0.003, octaves=3, persistence=0.5, lacunarity=2.0, base=seed + 10)
    humidity = pnoise2(wx * 0.003, wz * 0.003, octaves=3, persistence=0.5, lacunarity=2.0, base=seed + 20)
    biome = classify_biome(temp, humidity, height)
    return ColumnInfo(biome=biome, height=height, temperature=temp, humidity=humidity)


def _stone_noise(wx: int, y: int, wz: int, seed: int) -> float:
    return pnoise3(wx * 0.06, y * 0.06, wz * 0.06, octaves=2, persistence=0.5, lacunarity=2.0, base=seed + 500)


def _cave_noise(wx: int, y: int, wz: int, seed: int) -> float:
    return pnoise3(wx * 0.035, y * 0.045, wz * 0.035, octaves=3, persistence=0.55, lacunarity=2.05, base=seed + 1000)


def fill_column(
    blocks: Any,
    lx: int,
    lz: int,
    wx: int,
    wz: int,
    info: ColumnInfo,
    seed: int,
) -> None:
    h = info.height
    biome = info.biome

    if biome == "DESERT":
      surface = BLOCK_IDS["SAND"]
      subsurface = BLOCK_IDS["SAND"]
    elif biome in ("SNOW", "TUNDRA"):
      surface = BLOCK_IDS["SNOW"]
      subsurface = BLOCK_IDS["DIRT"]
    elif biome == "VOLCANIC":
      surface = BLOCK_IDS["LAVA_ROCK"]
      subsurface = BLOCK_IDS["STONE"]
    elif biome == "BATTLEFIELD":
      surface = BLOCK_IDS["BUNKER"]
      subsurface = BLOCK_IDS["STONE"]
    else:
      surface = BLOCK_IDS["GRASS"]
      subsurface = BLOCK_IDS["DIRT"]

    for y in range(0, h + 1):
        cave = _cave_noise(wx, y, wz, seed)
        if y > 18 and y < h - 4 and cave > 0.48:
            continue

        if y == h:
            blocks[lx, y, lz] = surface
        elif y >= h - 3:
            blocks[lx, y, lz] = subsurface
        else:
            rock = _stone_noise(wx, y, wz, seed)
            if biome == "VOLCANIC" and y > h - 14 and rock > 0.1:
                blocks[lx, y, lz] = BLOCK_IDS["LAVA_ROCK"]
            else:
                blocks[lx, y, lz] = BLOCK_IDS["STONE"]

    if h < SEA_LEVEL:
        for y in range(h + 1, SEA_LEVEL + 1):
            blocks[lx, y, lz] = BLOCK_IDS["WATER"]


def add_forest_features(blocks: Any, lx: int, lz: int, wx: int, wz: int, height: int, seed: int) -> None:
    density_noise = pnoise2(wx * 0.071, wz * 0.071, octaves=2, base=seed + 730)
    rng = (wx * 92821 + wz * 1237 + seed * 17) % 9973

    # Mais árvores em floresta, mantendo clareiras naturais
    if density_noise < 0.12 and rng % 9 != 0:
        return

    trunk_h = 4 + (rng % 4)
    max_y = min(CHUNK_HEIGHT - 2, height + trunk_h)

    for y in range(height + 1, max_y):
        blocks[lx, y, lz] = BLOCK_IDS["WOOD"]

    canopy_y = max_y
    canopy_radius = 2 if trunk_h < 6 else 3
    for dx in range(-canopy_radius, canopy_radius + 1):
        for dz in range(-canopy_radius, canopy_radius + 1):
            for dy in range(-2, 3):
                xx = lx + dx
                yy = canopy_y + dy
                zz = lz + dz
                if xx < 0 or xx >= CHUNK_SIZE_X or zz < 0 or zz >= CHUNK_SIZE_Z or yy < 0 or yy >= CHUNK_HEIGHT:
                    continue
                if abs(dx) + abs(dz) + abs(dy) <= (canopy_radius + 2):
                    if blocks[xx, yy, zz] == BLOCK_IDS["AIR"]:
                        blocks[xx, yy, zz] = BLOCK_IDS["LEAVES"]


def add_shrub_features(blocks: Any, lx: int, lz: int, wx: int, wz: int, height: int, biome: str, seed: int) -> None:
    if biome not in ("PLAINS", "FOREST", "TUNDRA"):
        return
    n = pnoise2(wx * 0.11, wz * 0.11, octaves=1, base=seed + 980)
    if n < 0.35:
        return

    y = height + 1
    if y >= CHUNK_HEIGHT:
        return

    if blocks[lx, y, lz] == BLOCK_IDS["AIR"]:
        blocks[lx, y, lz] = BLOCK_IDS["LEAVES"]

    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        xx = lx + dx
        zz = lz + dz
        if 0 <= xx < CHUNK_SIZE_X and 0 <= zz < CHUNK_SIZE_Z and blocks[xx, y, zz] == BLOCK_IDS["AIR"]:
            blocks[xx, y, zz] = BLOCK_IDS["LEAVES"]


def add_bunkers(blocks: Any, lx: int, lz: int, height: int, seed: int, biome: str) -> None:
    if biome != "BATTLEFIELD":
        return
    rng = (seed + lx * 97 + lz * 193) % 100
    if rng > 6:
        return

    y0 = min(CHUNK_HEIGHT - 10, max(10, height - 1))
    for y in range(y0, y0 + 3):
        for dx in range(-1, 2):
            for dz in range(-1, 2):
                xx = lx + dx
                zz = lz + dz
                if 0 <= xx < CHUNK_SIZE_X and 0 <= zz < CHUNK_SIZE_Z:
                    blocks[xx, y, zz] = BLOCK_IDS["BUNKER"]


def generate_chunk(chunk_x: int, chunk_z: int, seed: int = 42) -> Any:
    """
    Gera um chunk 16x256x16 com biomas, montanhas dramáticas e cavernas.
    """
    blocks = np.zeros((CHUNK_SIZE_X, CHUNK_HEIGHT, CHUNK_SIZE_Z), dtype=np.uint8)

    for lx in range(CHUNK_SIZE_X):
        for lz in range(CHUNK_SIZE_Z):
            wx = chunk_x * CHUNK_SIZE_X + lx
            wz = chunk_z * CHUNK_SIZE_Z + lz

            info = _column_info(wx, wz, seed)
            fill_column(blocks, lx, lz, wx, wz, info, seed)

            if info.biome == "FOREST":
                add_forest_features(blocks, lx, lz, wx, wz, info.height, seed)

            add_shrub_features(blocks, lx, lz, wx, wz, info.height, info.biome, seed)
            add_bunkers(blocks, lx, lz, info.height, seed, info.biome)

    return blocks


def get_map_seed(map_name: str) -> int:
    cfg = MAPS.get(map_name, MAPS["MOUNTAIN_WARFARE"])
    return int(cfg["seed"])


def serialize_chunk(chunk: Any) -> List[List[List[int]]]:
    return chunk.astype(np.uint8).tolist()


def generate_chunk_payload(chunk_x: int, chunk_z: int, map_name: str = "MOUNTAIN_WARFARE") -> Dict:
    seed = get_map_seed(map_name)
    chunk = generate_chunk(chunk_x, chunk_z, seed)
    return {
        "chunk_x": chunk_x,
        "chunk_z": chunk_z,
        "seed": seed,
        "map": map_name,
        "blocks": serialize_chunk(chunk),
    }


def get_heightmap(chunk_x: int, chunk_z: int, seed: int) -> Any:
    hm = np.zeros((CHUNK_SIZE_X, CHUNK_SIZE_Z), dtype=np.uint8)
    for lx in range(CHUNK_SIZE_X):
        for lz in range(CHUNK_SIZE_Z):
            wx = chunk_x * CHUNK_SIZE_X + lx
            wz = chunk_z * CHUNK_SIZE_Z + lz
            hm[lx, lz] = _column_info(wx, wz, seed).height
    return hm