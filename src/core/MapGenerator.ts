import { createNoise2D, NoiseFunction2D } from 'simplex-noise';
import { HexCoord, hexKey } from '../utils/HexMath';
import { TerrainType } from './Terrain';
import { Tile } from './Tile';

/**
 * Configuration for map generation
 */
export interface MapConfig {
  width: number; // Width in hexes
  height: number; // Height in hexes
  seed?: string; // Optional seed for reproducible maps
}

/**
 * Generates procedural maps using layered noise.
 *
 * Architecture note: This class is responsible for creating the initial map state.
 * It uses multiple octaves of noise to create natural-looking terrain.
 */
export class MapGenerator {
  private noise: NoiseFunction2D;

  constructor(seed?: string) {
    // Create noise function with optional seed
    this.noise = createNoise2D();
  }

  /**
   * Generate a complete map with natural terrain
   */
  generate(config: MapConfig): Map<string, Tile> {
    const tiles = new Map<string, Tile>();

    // Generate hexagonal map shape
    for (let r = 0; r < config.height; r++) {
      const rOffset = Math.floor(r / 2);
      for (let q = -rOffset; q < config.width - rOffset; q++) {
        const coord: HexCoord = { q, r };
        const terrain = this.generateTerrain(coord);
        tiles.set(hexKey(coord), new Tile(coord, terrain));
      }
    }

    // Post-processing: ensure coasts are adjacent to oceans
    this.generateCoastlines(tiles);

    return tiles;
  }

  /**
   * Generate terrain for a single hex using layered noise
   */
  private generateTerrain(coord: HexCoord): TerrainType {
    // Use multiple octaves for more natural terrain
    // Higher frequency = more detail, lower amplitude = less influence
    const elevation =
      this.noise(coord.q * 0.05, coord.r * 0.05) * 1.0 +
      this.noise(coord.q * 0.1, coord.r * 0.1) * 0.5 +
      this.noise(coord.q * 0.2, coord.r * 0.2) * 0.25;

    // Normalize to 0-1 range (simplex noise returns -1 to 1)
    const normalizedElevation = (elevation + 1.75) / 3.5;

    // Additional noise layer for vegetation/terrain variation
    const moisture = (this.noise(coord.q * 0.08 + 100, coord.r * 0.08 + 100) + 1) / 2;

    // Convert elevation to terrain type with some moisture influence
    return this.elevationToTerrain(normalizedElevation, moisture);
  }

  /**
   * Map elevation and moisture values to terrain types
   */
  private elevationToTerrain(elevation: number, moisture: number): TerrainType {
    // Ocean and coast
    if (elevation < 0.35) return TerrainType.OCEAN;
    if (elevation < 0.42) return TerrainType.COAST;

    // Land terrain - use moisture to vary between grassland/plains/forest
    if (elevation < 0.55) {
      if (moisture > 0.6) return TerrainType.GRASSLAND;
      if (moisture > 0.4) return TerrainType.PLAINS;
      return TerrainType.GRASSLAND;
    }

    // Higher elevations
    if (elevation < 0.65) {
      return moisture > 0.5 ? TerrainType.FOREST : TerrainType.PLAINS;
    }

    if (elevation < 0.75) return TerrainType.HILLS;

    return TerrainType.MOUNTAINS;
  }

  /**
   * Post-processing: ensure coastlines are properly placed between ocean and land
   */
  private generateCoastlines(tiles: Map<string, Tile>): void {
    const coastCandidates: Tile[] = [];

    // Find all land tiles adjacent to ocean
    for (const tile of tiles.values()) {
      if (tile.terrain !== TerrainType.OCEAN && tile.terrain !== TerrainType.COAST) {
        // Check if any neighbor is ocean
        const neighbors = this.getNeighborTiles(tile.coord, tiles);
        const hasOceanNeighbor = neighbors.some(n => n.terrain === TerrainType.OCEAN);

        if (hasOceanNeighbor) {
          coastCandidates.push(tile);
        }
      }
    }

    // Convert low-elevation land tiles near ocean to coast
    for (const tile of coastCandidates) {
      if (tile.terrain === TerrainType.PLAINS || tile.terrain === TerrainType.GRASSLAND) {
        tile.terrain = TerrainType.COAST;
      }
    }
  }

  /**
   * Helper to get neighboring tiles
   */
  private getNeighborTiles(coord: HexCoord, tiles: Map<string, Tile>): Tile[] {
    const directions = [
      { q: 1, r: 0 },
      { q: 1, r: -1 },
      { q: 0, r: -1 },
      { q: -1, r: 0 },
      { q: -1, r: 1 },
      { q: 0, r: 1 },
    ];

    const neighbors: Tile[] = [];
    for (const dir of directions) {
      const neighborCoord = { q: coord.q + dir.q, r: coord.r + dir.r };
      const neighbor = tiles.get(hexKey(neighborCoord));
      if (neighbor) {
        neighbors.push(neighbor);
      }
    }

    return neighbors;
  }
}
