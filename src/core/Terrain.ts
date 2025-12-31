/**
 * Terrain types for map tiles.
 * Each terrain type has different gameplay implications (movement cost, resources, etc.)
 */
export enum TerrainType {
  OCEAN = 'ocean',
  COAST = 'coast',
  PLAINS = 'plains',
  GRASSLAND = 'grassland',
  FOREST = 'forest',
  HILLS = 'hills',
  MOUNTAINS = 'mountains',
}

/**
 * Visual configuration for each terrain type
 */
export interface TerrainConfig {
  color: number; // Hex color for rendering
  elevation: number; // Relative height (used for generation and gameplay)
  name: string;
}

export const TERRAIN_CONFIGS: Record<TerrainType, TerrainConfig> = {
  [TerrainType.OCEAN]: {
    color: 0x1a4d7a,
    elevation: 0,
    name: 'Ocean',
  },
  [TerrainType.COAST]: {
    color: 0x2d7db3,
    elevation: 0.2,
    name: 'Coast',
  },
  [TerrainType.PLAINS]: {
    color: 0xd4c19c,
    elevation: 0.4,
    name: 'Plains',
  },
  [TerrainType.GRASSLAND]: {
    color: 0x7cb342,
    elevation: 0.45,
    name: 'Grassland',
  },
  [TerrainType.FOREST]: {
    color: 0x2e7d32,
    elevation: 0.5,
    name: 'Forest',
  },
  [TerrainType.HILLS]: {
    color: 0x8d6e63,
    elevation: 0.65,
    name: 'Hills',
  },
  [TerrainType.MOUNTAINS]: {
    color: 0x5d4037,
    elevation: 0.8,
    name: 'Mountains',
  },
};
