import { Application } from 'pixi.js';
import { GameMap } from './core/GameMap';
import { MapRenderer } from './rendering/MapRenderer';

/**
 * Main entry point for the game.
 *
 * Architecture overview:
 * - Core (game logic): GameMap, Tile, TerrainType, MapGenerator
 *   - These classes contain no rendering code
 *   - Can be serialized, tested, simulated without graphics
 *
 * - Rendering: MapRenderer, Camera
 *   - Reads from core classes to display the game
 *   - Handles all PixiJS interaction
 *   - Manages camera/viewport
 *
 * - Utils: HexMath
 *   - Coordinate conversion and hex geometry
 *   - Used by both core and rendering layers
 */

async function main() {
  // Create PixiJS application
  const app = new Application();
  await app.init({
    width: window.innerWidth,
    height: window.innerHeight,
    backgroundColor: 0x1a1a1a,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  });

  // Add canvas to DOM
  const container = document.getElementById('game-container');
  if (!container) {
    throw new Error('Game container not found');
  }
  container.appendChild(app.canvas as HTMLCanvasElement);

  // Generate the game map (pure data, no rendering)
  console.log('Generating map...');
  const map = new GameMap({
    width: 50,
    height: 40,
  });
  console.log(`Generated ${map.getTileCount()} tiles`);

  // Create renderer and display the map
  console.log('Rendering map...');
  const renderer = new MapRenderer(app, 30);
  renderer.renderMap(map);

  console.log('Game initialized!');
  console.log('');
  console.log('=== CONTROLS ===');
  console.log('Panning:');
  console.log('  • Click and drag (with inertia on release)');
  console.log('  • Arrow keys');
  console.log('  • Move mouse to screen edges');
  console.log('');
  console.log('Zoom:');
  console.log('  • Mouse wheel (zooms toward screen center)');
  console.log('');
  console.log('Map behavior:');
  console.log('  • Wraps horizontally (cylindrical - no east/west edges)');
  console.log('  • Hard stops at north/south edges');
  console.log('===============');
}

main().catch(console.error);
