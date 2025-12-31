import { HexCoord } from '../utils/HexMath';
import { TerrainType } from './Terrain';

/**
 * Represents a single tile on the map.
 * This is the core data model - it contains no rendering logic.
 */
export class Tile {
  readonly coord: HexCoord;
  terrain: TerrainType;

  // Future expansion: resources, improvements, units, etc.
  // resource?: ResourceType;
  // improvement?: ImprovementType;
  // unit?: Unit;

  constructor(coord: HexCoord, terrain: TerrainType) {
    this.coord = coord;
    this.terrain = terrain;
  }
}
