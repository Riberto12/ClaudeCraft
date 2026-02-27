export const BLOCKS = {
  AIR: { id: 0, color: null, name: "Air", destroyable: false },
  GRASS: { id: 1, color: "#5DBB4A", topColor: "#4CAF50", name: "Grass" },
  DIRT: { id: 2, color: "#8B5E3C", name: "Dirt" },
  STONE: { id: 3, color: "#9E9E9E", name: "Stone" },
  SAND: { id: 4, color: "#F4D03F", name: "Sand" },
  SNOW: { id: 5, color: "#ECF0F1", emissive: 0.1, name: "Snow" },
  LAVA_ROCK: { id: 6, color: "#B71C1C", emissive: 0.3, name: "Lava Rock" },
  WOOD: { id: 7, color: "#795548", name: "Wood" },
  LEAVES: { id: 8, color: "#2E7D32", transparent: true, name: "Leaves" },
  WATER: { id: 9, color: "#1565C0", transparent: true, alpha: 0.6, name: "Water" },
  BUNKER: { id: 10, color: "#607D8B", name: "Bunker" },
  BARRICADE: { id: 11, color: "#4E342E", name: "Barricade" },
  EXPLOSIVE: { id: 12, color: "#FF5722", destroyable: true, name: "Explosive" }
};

export const BLOCK_BY_ID = Object.fromEntries(
  Object.values(BLOCKS).map((block) => [block.id, block])
);

export const BIOME_SURFACE_BLOCK = {
  PLAINS: BLOCKS.GRASS.id,
  DESERT: BLOCKS.SAND.id,
  FOREST: BLOCKS.GRASS.id,
  TUNDRA: BLOCKS.SNOW.id,
  SNOW: BLOCKS.SNOW.id,
  VOLCANIC: BLOCKS.LAVA_ROCK.id,
  BATTLEFIELD: BLOCKS.BUNKER.id
};

export function getBlockById(id) {
  return BLOCK_BY_ID[id] ?? BLOCKS.AIR;
}

export function isBlockSolid(id) {
  if (id === BLOCKS.AIR.id) return false;
  const block = getBlockById(id);
  return !block.transparent;
}