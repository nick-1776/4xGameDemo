import { HexCoord, hexKey } from '../utils/HexMath';
import { Tile } from './Tile';
import { MapGenerator, MapConfig } from './MapGenerator';

/**
 * The main game map - manages all tiles and provides query methods.
 *
 * Architecture note: This is the core data model for the map.
 * It's completely independent of rendering - you could serialize this to JSON,
 * send it over a network, or render it with a different renderer.
 */
export class GameMap {
  private tiles: Map<string, Tile>;
  readonly width: number;
  readonly height: number;

  constructor(config: MapConfig) {
    this.width = config.width;
    this.height = config.height;

    const generator = new MapGenerator(config.seed);
    this.tiles = generator.generate(config);
  }

  /**
   * Get a tile at specific coordinates
   */
  getTile(coord: HexCoord): Tile | undefined {
    return this.tiles.get(hexKey(coord));
  }

  /**
   * Get all tiles (for rendering or iteration)
   */
  getAllTiles(): Tile[] {
    return Array.from(this.tiles.values());
  }

  /**
   * Get the number of tiles in the map
   */
  getTileCount(): number {
    return this.tiles.size;
  }
}
