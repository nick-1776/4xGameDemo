import { Application, Graphics, Container } from 'pixi.js';
import { GameMap } from '../core/GameMap';
import { HexLayout } from '../utils/HexMath';
import { TERRAIN_CONFIGS } from '../core/Terrain';
import { Camera } from './Camera';
import { Tile } from '../core/Tile';

/**
 * Renders the game map using PixiJS with optimized dynamic tile rendering.
 *
 * Optimizations:
 * - Cache tile world positions (avoid recalculating every frame)
 * - Pool Graphics objects for reuse (avoid GC pressure)
 * - Only re-render when camera moves significantly
 * - Early-exit visibility checks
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

  // Cache tile world positions to avoid recalculating
  private tilePositionCache: Map<Tile, { x: number; y: number }> = new Map();

  // Pool of reusable Graphics objects
  private graphicsPool: Graphics[] = [];
  private activeGraphics: Graphics[] = [];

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

    // Pre-cache all tile positions
    this.cacheTilePositions(map);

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
   * Pre-calculate and cache all tile world positions
   */
  private cacheTilePositions(map: GameMap): void {
    this.tilePositionCache.clear();
    for (const tile of map.getAllTiles()) {
      const pos = this.hexLayout.hexToPixel(tile.coord);
      this.tilePositionCache.set(tile, pos);
    }
  }

  /**
   * Get a Graphics object from the pool or create a new one
   */
  private getGraphics(): Graphics {
    let graphics = this.graphicsPool.pop();
    if (!graphics) {
      graphics = new Graphics();
    }
    graphics.clear();
    this.activeGraphics.push(graphics);
    return graphics;
  }

  /**
   * Return all active graphics to the pool
   */
  private recycleGraphics(): void {
    for (const graphics of this.activeGraphics) {
      graphics.clear();
      this.graphicsPool.push(graphics);
    }
    this.activeGraphics.length = 0;
  }

  /**
   * Render only the tiles visible in the current viewport
   */
  private renderVisibleTiles(): void {
    if (!this.map) return;

    // Remove all graphics from container but keep them in pool
    this.container.removeChildren();
    this.recycleGraphics();

    // Get viewport bounds in world space
    const viewportBounds = this.getViewportBounds();

    // Early exit: calculate padding once
    const padding = this.hexLayout.size * 2;

    // Calculate which "wrap instances" of the map we need to render
    const leftmostWrapIndex = Math.floor(viewportBounds.minX / this.mapWorldWidth);
    const rightmostWrapIndex = Math.ceil(viewportBounds.maxX / this.mapWorldWidth);

    // Render tiles for each wrap instance
    for (let wrapIndex = leftmostWrapIndex; wrapIndex <= rightmostWrapIndex; wrapIndex++) {
      const xOffset = wrapIndex * this.mapWorldWidth;

      // Iterate through all tiles
      for (const tile of this.map.getAllTiles()) {
        // Get cached position
        const tilePos = this.tilePositionCache.get(tile)!;
        const wrappedX = tilePos.x + xOffset;

        // Fast visibility check with inlined padding
        if (
          wrappedX + padding >= viewportBounds.minX &&
          wrappedX - padding <= viewportBounds.maxX &&
          tilePos.y + padding >= viewportBounds.minY &&
          tilePos.y - padding <= viewportBounds.maxY
        ) {
          this.renderTileAt(tile, wrappedX, tilePos.y);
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
    // Inline calculations to avoid function call overhead
    const scale = this.camera.scale;
    const invScale = 1 / scale;

    const minX = -this.camera.x * invScale;
    const minY = -this.camera.y * invScale;
    const maxX = (this.app.screen.width - this.camera.x) * invScale;
    const maxY = (this.app.screen.height - this.camera.y) * invScale;

    return { minX, maxX, minY, maxY };
  }

  /**
   * Render a single tile at a specific world position
   */
  private renderTileAt(tile: Tile, worldX: number, worldY: number): void {
    const graphics = this.getGraphics();
    const config = TERRAIN_CONFIGS[tile.terrain];

    // Get hex corners at original position (from cache to avoid recalculation)
    const corners = this.hexLayout.getCorners(tile.coord);

    // Get cached base position
    const basePos = this.tilePositionCache.get(tile)!;

    // Calculate offset
    const offsetX = worldX - basePos.x;
    const offsetY = worldY - basePos.y;

    // Build corner array directly (avoid intermediate array allocation)
    const cornerPoints: number[] = new Array(12); // 6 corners * 2 coords
    for (let i = 0; i < 6; i++) {
      cornerPoints[i * 2] = corners[i].x + offsetX;
      cornerPoints[i * 2 + 1] = corners[i].y + offsetY;
    }

    // Draw hex polygon
    graphics.poly(cornerPoints);
    graphics.fill({ color: config.color });

    // Draw border
    graphics.poly(cornerPoints);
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
    this.tilePositionCache.clear();
    this.graphicsPool.length = 0;
    this.activeGraphics.length = 0;
  }
}
