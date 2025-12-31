import { Application, Graphics, Container } from 'pixi.js';
import { GameMap } from '../core/GameMap';
import { HexLayout } from '../utils/HexMath';
import { TERRAIN_CONFIGS } from '../core/Terrain';
import { Camera } from './Camera';
import { Tile } from '../core/Tile';

/**
 * Renders the game map using PixiJS with dynamic tile rendering.
 *
 * Strategy:
 * - Render only visible tiles each frame
 * - For horizontal wrapping: calculate how many "map widths" away each wrap instance should be
 * - Only re-render when camera position changes significantly
 */
export class MapRenderer {
  private app: Application;
  private camera: Camera;
  private hexLayout: HexLayout;
  private map?: GameMap;

  // Single container for all visible tiles
  private container: Container;

  // Map dimensions in world coordinates
  private mapWorldWidth: number = 0;
  private mapWorldHeight: number = 0;

  // Track last render position to avoid re-rendering when not needed
  private lastRenderCameraX: number = 0;
  private lastRenderCameraY: number = 0;
  private lastRenderScale: number = 1;

  // Update loop
  private lastFrameTime: number = 0;

  constructor(app: Application, hexSize: number = 30) {
    this.app = app;
    this.camera = new Camera(app.screen.width, app.screen.height);
    this.hexLayout = new HexLayout(hexSize);

    this.container = new Container();
    this.app.stage.addChild(this.container);

    this.setupEventListeners();
    this.startUpdateLoop();
  }

  /**
   * Render the entire map (initial setup)
   */
  renderMap(map: GameMap): void {
    this.map = map;

    // Calculate map bounds
    this.calculateMapBounds(map);

    // Inform camera of map bounds
    this.camera.setMapBounds(this.mapWorldWidth, this.mapWorldHeight);

    // Center camera on map
    const centerTile = map.getTile({ q: Math.floor(map.width / 2), r: Math.floor(map.height / 2) });
    if (centerTile) {
      const center = this.hexLayout.hexToPixel(centerTile.coord);
      this.camera.centerOn(center.x, center.y);
    }

    // Initial render
    this.renderVisibleTiles();
  }

  /**
   * Calculate the world-space bounding box of the map
   */
  private calculateMapBounds(map: GameMap): void {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const tile of map.getAllTiles()) {
      const corners = this.hexLayout.getCorners(tile.coord);
      for (const corner of corners) {
        minX = Math.min(minX, corner.x);
        maxX = Math.max(maxX, corner.x);
        minY = Math.min(minY, corner.y);
        maxY = Math.max(maxY, corner.y);
      }
    }

    this.mapWorldWidth = maxX - minX;
    this.mapWorldHeight = maxY - minY;

    // Adjust hex layout to normalize coordinate system
    this.hexLayout = new HexLayout(this.hexLayout.size, { x: -minX, y: -minY });
  }

  /**
   * Render only the tiles visible in the current viewport
   */
  private renderVisibleTiles(): void {
    if (!this.map) return;

    // Clear existing graphics
    this.container.removeChildren();

    // Get viewport bounds in world space
    const viewportBounds = this.getViewportBounds();

    // Calculate which "wrap instances" of the map we need to render
    // For horizontal wrapping: determine the range of map copies needed
    const scaledMapWidth = this.mapWorldWidth * this.camera.scale;

    // Find the leftmost wrap instance that could be visible
    const leftmostWrapIndex = Math.floor((viewportBounds.minX) / this.mapWorldWidth);

    // Find the rightmost wrap instance that could be visible
    const rightmostWrapIndex = Math.ceil((viewportBounds.maxX) / this.mapWorldWidth);

    // Render tiles for each wrap instance
    for (let wrapIndex = leftmostWrapIndex; wrapIndex <= rightmostWrapIndex; wrapIndex++) {
      const xOffset = wrapIndex * this.mapWorldWidth;

      // Render all tiles at this wrap position
      for (const tile of this.map.getAllTiles()) {
        const tileWorldPos = this.hexLayout.hexToPixel(tile.coord);
        const wrappedX = tileWorldPos.x + xOffset;

        // Check if this wrapped tile is visible
        if (this.isTileVisible(wrappedX, tileWorldPos.y, viewportBounds)) {
          this.renderTileAt(tile, wrappedX, tileWorldPos.y);
        }
      }
    }

    // Update last render position
    this.lastRenderCameraX = this.camera.x;
    this.lastRenderCameraY = this.camera.y;
    this.lastRenderScale = this.camera.scale;
  }

  /**
   * Get viewport bounds in world coordinates
   */
  private getViewportBounds(): { minX: number; maxX: number; minY: number; maxY: number } {
    // Top-left corner of viewport in world space
    const topLeft = this.camera.screenToWorld(0, 0);

    // Bottom-right corner of viewport in world space
    const bottomRight = this.camera.screenToWorld(this.app.screen.width, this.app.screen.height);

    return {
      minX: topLeft.x,
      maxX: bottomRight.x,
      minY: topLeft.y,
      maxY: bottomRight.y,
    };
  }

  /**
   * Check if a tile at the given world position is visible in viewport
   */
  private isTileVisible(
    worldX: number,
    worldY: number,
    bounds: { minX: number; maxX: number; minY: number; maxY: number }
  ): boolean {
    // Add padding for hex size to catch tiles partially visible
    const padding = this.hexLayout.size * 2;

    return (
      worldX + padding >= bounds.minX &&
      worldX - padding <= bounds.maxX &&
      worldY + padding >= bounds.minY &&
      worldY - padding <= bounds.maxY
    );
  }

  /**
   * Render a single tile at a specific world position
   */
  private renderTileAt(tile: Tile, worldX: number, worldY: number): void {
    const graphics = new Graphics();
    const config = TERRAIN_CONFIGS[tile.terrain];

    // Get hex corners at original position
    const corners = this.hexLayout.getCorners(tile.coord);

    // Calculate offset to wrapped position
    const basePos = this.hexLayout.hexToPixel(tile.coord);
    const offset = { x: worldX - basePos.x, y: worldY - basePos.y };

    // Apply offset to corners
    const wrappedCorners = corners.map(c => ({ x: c.x + offset.x, y: c.y + offset.y }));

    // Draw hex polygon
    graphics.poly(wrappedCorners.flatMap(c => [c.x, c.y]));
    graphics.fill({ color: config.color });

    // Draw border
    graphics.poly(wrappedCorners.flatMap(c => [c.x, c.y]));
    graphics.stroke({ color: 0x000000, width: 1, alpha: 0.3 });

    this.container.addChild(graphics);
  }

  /**
   * Check if we need to re-render (camera moved significantly)
   */
  private needsRerender(): boolean {
    const threshold = 1; // Re-render if camera moved more than 1 pixel
    const scaleThreshold = 0.01; // Re-render if scale changed

    return (
      Math.abs(this.camera.x - this.lastRenderCameraX) > threshold ||
      Math.abs(this.camera.y - this.lastRenderCameraY) > threshold ||
      Math.abs(this.camera.scale - this.lastRenderScale) > scaleThreshold
    );
  }

  /**
   * Update camera transform and re-render if needed
   */
  private updateCameraTransform(): void {
    // Apply camera transform to container
    this.container.position.set(this.camera.x, this.camera.y);
    this.container.scale.set(this.camera.scale);

    // Only re-render if camera moved significantly
    if (this.needsRerender()) {
      this.renderVisibleTiles();
    }
  }

  /**
   * Start the update loop for camera and rendering
   */
  private startUpdateLoop(): void {
    const loop = (currentTime: number) => {
      const deltaTime = this.lastFrameTime === 0 ? 16 : currentTime - this.lastFrameTime;
      this.lastFrameTime = currentTime;

      // Update camera (handles inertia, edge scrolling, arrow keys)
      this.camera.update(deltaTime);

      // Update rendering
      this.updateCameraTransform();

      requestAnimationFrame(loop);
    };

    requestAnimationFrame(loop);
  }

  /**
   * Setup event listeners for camera controls
   */
  private setupEventListeners(): void {
    const canvas = this.app.canvas as HTMLCanvasElement;

    // Mouse down - start drag pan
    canvas.addEventListener('mousedown', (e: MouseEvent) => {
      this.camera.startPan(e.clientX, e.clientY);
    });

    // Mouse move - update pan and track position for edge scrolling
    canvas.addEventListener('mousemove', (e: MouseEvent) => {
      this.camera.updatePan(e.clientX, e.clientY);
      this.camera.updateMousePosition(e.clientX, e.clientY);
    });

    // Mouse up - end pan
    canvas.addEventListener('mouseup', () => {
      this.camera.endPan();
    });

    // Mouse leave - end pan and stop edge scrolling
    canvas.addEventListener('mouseleave', () => {
      this.camera.endPan();
      this.camera.mouseLeaveViewport();
    });

    // Mouse enter - enable edge scrolling
    canvas.addEventListener('mouseenter', (e: MouseEvent) => {
      this.camera.updateMousePosition(e.clientX, e.clientY);
    });

    // Mouse wheel - zoom (center-based, not cursor-based)
    canvas.addEventListener('wheel', (e: WheelEvent) => {
      e.preventDefault();
      this.camera.zoom(e.deltaY);
    });

    // Arrow keys - pan
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      this.camera.onKeyDown(e.key);
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.camera.onKeyUp(e.key);
    });

    // Window resize
    window.addEventListener('resize', () => {
      this.app.renderer.resize(window.innerWidth, window.innerHeight);
      this.camera.resize(window.innerWidth, window.innerHeight);
    });
  }

  /**
   * Cleanup
   */
  destroy(): void {
    this.container.removeChildren();
    this.app.stage.removeChild(this.container);
  }
}
