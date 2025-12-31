import { Point } from '../utils/HexMath';

/**
 * Camera controls for panning and zooming the map view.
 *
 * Features:
 * - Horizontal wrapping (cylindrical map - no east/west edges)
 * - Vertical clamping (hard stops at north/south edges)
 * - Multiple pan methods: drag, edge scroll, arrow keys
 * - Center-based zoom (not cursor-based)
 * - Drag release inertia with easing
 */

// ============================================================================
// TUNING CONSTANTS - Adjust these to tweak camera behavior
// ============================================================================

/** Edge scrolling: distance from viewport edge that triggers scrolling (pixels) */
const EDGE_SCROLL_ZONE = 20;

/** Edge scrolling: maximum pan speed (pixels per frame) */
const EDGE_SCROLL_SPEED = 8;

/** Arrow key panning: speed (pixels per frame) */
const ARROW_KEY_SPEED = 6;

/** Drag panning: inertia duration after release (milliseconds) */
const INERTIA_DURATION = 200;

/** Drag panning: inertia friction coefficient (0-1, higher = more friction) */
const INERTIA_FRICTION = 0.92;

/** Zoom: smooth zoom speed multiplier */
const ZOOM_SPEED = 0.1;

/** Zoom: maximum zoom-in level (higher = more zoomed in) */
const MAX_ZOOM_IN = 2.0;

/** Zoom: maximum zoom-out as fraction of map height (0.5 = half map height visible) */
const MAX_ZOOM_OUT_MAP_FRACTION = 0.5;

// ============================================================================

export class Camera {
  // Camera position in world space
  x: number = 0;
  y: number = 0;

  // Zoom level (1.0 = 100%)
  private _scale: number = 1.0;
  private _minScale: number = 0.3; // Calculated dynamically
  private _maxScale: number = MAX_ZOOM_IN;

  // Viewport dimensions
  private viewportWidth: number;
  private viewportHeight: number;

  // Map bounds (set by renderer)
  private mapWorldWidth: number = 0;
  private mapWorldHeight: number = 0;

  // Drag panning state
  private isDragging: boolean = false;
  private lastMousePos: Point = { x: 0, y: 0 };
  private dragVelocity: Point = { x: 0, y: 0 };

  // Inertia state
  private inertiaVelocity: Point = { x: 0, y: 0 };
  private hasInertia: boolean = false;

  // Edge scrolling state
  private mousePos: Point = { x: 0, y: 0 };
  private isMouseInViewport: boolean = false;

  // Arrow key state
  private arrowKeys: { [key: string]: boolean } = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
  };

  constructor(viewportWidth: number, viewportHeight: number) {
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;
  }

  get scale(): number {
    return this._scale;
  }

  get minScale(): number {
    return this._minScale;
  }

  get maxScale(): number {
    return this._maxScale;
  }

  /**
   * Set map bounds and recalculate zoom constraints
   */
  setMapBounds(worldWidth: number, worldHeight: number): void {
    this.mapWorldWidth = worldWidth;
    this.mapWorldHeight = worldHeight;

    // Calculate minimum zoom: show at most half the map height
    this._minScale = this.viewportHeight / (worldHeight * MAX_ZOOM_OUT_MAP_FRACTION);

    // Ensure current scale respects constraints
    this._scale = Math.max(this._minScale, Math.min(this._maxScale, this._scale));

    // Apply constraints
    this.applyConstraints();
  }

  /**
   * Update viewport size (call when window resizes)
   */
  resize(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;

    // Recalculate minimum zoom
    if (this.mapWorldHeight > 0) {
      this._minScale = this.viewportHeight / (this.mapWorldHeight * MAX_ZOOM_OUT_MAP_FRACTION);
      this._scale = Math.max(this._minScale, Math.min(this._maxScale, this._scale));
    }

    this.applyConstraints();
  }

  // ============================================================================
  // Drag Panning
  // ============================================================================

  startPan(x: number, y: number): void {
    this.isDragging = true;
    this.lastMousePos = { x, y };
    this.dragVelocity = { x: 0, y: 0 };
    this.hasInertia = false; // Stop any existing inertia
  }

  updatePan(x: number, y: number): void {
    if (!this.isDragging) return;

    const dx = x - this.lastMousePos.x;
    const dy = y - this.lastMousePos.y;

    this.x += dx;
    this.y += dy;

    // Track velocity for inertia
    this.dragVelocity = { x: dx, y: dy };

    this.lastMousePos = { x, y };
    this.applyConstraints();
  }

  endPan(): void {
    if (!this.isDragging) return;

    this.isDragging = false;

    // Start inertia if there's significant velocity
    const speed = Math.sqrt(this.dragVelocity.x ** 2 + this.dragVelocity.y ** 2);
    if (speed > 1) {
      this.inertiaVelocity = { ...this.dragVelocity };
      this.hasInertia = true;
    }
  }

  // ============================================================================
  // Edge Scrolling
  // ============================================================================

  updateMousePosition(x: number, y: number): void {
    this.mousePos = { x, y };
    this.isMouseInViewport = true;
  }

  mouseLeaveViewport(): void {
    this.isMouseInViewport = false;
  }

  // ============================================================================
  // Arrow Key Panning
  // ============================================================================

  onKeyDown(key: string): void {
    if (key in this.arrowKeys) {
      this.arrowKeys[key] = true;
      this.hasInertia = false; // Stop inertia when user takes control
    }
  }

  onKeyUp(key: string): void {
    if (key in this.arrowKeys) {
      this.arrowKeys[key] = false;
    }
  }

  // ============================================================================
  // Zooming
  // ============================================================================

  /**
   * Zoom toward screen center (not cursor)
   * @param delta - Scroll delta (positive = zoom out, negative = zoom in)
   */
  zoom(delta: number): void {
    const zoomChange = delta > 0 ? -ZOOM_SPEED : ZOOM_SPEED;
    const newScale = Math.max(
      this._minScale,
      Math.min(this._maxScale, this._scale * (1 + zoomChange))
    );

    if (newScale === this._scale) return; // Hit zoom limit

    // Get screen center
    const centerX = this.viewportWidth / 2;
    const centerY = this.viewportHeight / 2;

    // Calculate world position at screen center before zoom
    const worldX = (centerX - this.x) / this._scale;
    const worldY = (centerY - this.y) / this._scale;

    // Update scale
    this._scale = newScale;

    // Recalculate camera position to keep same world point at screen center
    this.x = centerX - worldX * this._scale;
    this.y = centerY - worldY * this._scale;

    this.applyConstraints();
  }

  // ============================================================================
  // Update Loop
  // ============================================================================

  /**
   * Update camera state (call every frame)
   */
  update(deltaTime: number): void {
    let moved = false;

    // Apply edge scrolling
    if (this.isMouseInViewport && !this.isDragging) {
      const edgeDelta = this.calculateEdgeScrollDelta();
      if (edgeDelta.x !== 0 || edgeDelta.y !== 0) {
        this.x += edgeDelta.x;
        this.y += edgeDelta.y;
        this.hasInertia = false; // Stop inertia
        moved = true;
      }
    }

    // Apply arrow key panning
    if (!this.isDragging) {
      const arrowDelta = this.calculateArrowKeyDelta();
      if (arrowDelta.x !== 0 || arrowDelta.y !== 0) {
        this.x += arrowDelta.x;
        this.y += arrowDelta.y;
        this.hasInertia = false; // Stop inertia
        moved = true;
      }
    }

    // Apply inertia
    if (this.hasInertia && !this.isDragging) {
      this.x += this.inertiaVelocity.x;
      this.y += this.inertiaVelocity.y;

      // Apply friction
      this.inertiaVelocity.x *= INERTIA_FRICTION;
      this.inertiaVelocity.y *= INERTIA_FRICTION;

      // Stop inertia when velocity is negligible
      const speed = Math.sqrt(this.inertiaVelocity.x ** 2 + this.inertiaVelocity.y ** 2);
      if (speed < 0.1) {
        this.hasInertia = false;
        this.inertiaVelocity = { x: 0, y: 0 };
      }

      moved = true;
    }

    if (moved) {
      this.applyConstraints();
    }
  }

  /**
   * Calculate edge scroll delta based on mouse position
   */
  private calculateEdgeScrollDelta(): Point {
    const delta = { x: 0, y: 0 };

    // Left edge
    if (this.mousePos.x < EDGE_SCROLL_ZONE) {
      const factor = 1 - this.mousePos.x / EDGE_SCROLL_ZONE;
      delta.x = EDGE_SCROLL_SPEED * factor;
    }
    // Right edge
    else if (this.mousePos.x > this.viewportWidth - EDGE_SCROLL_ZONE) {
      const factor = (this.mousePos.x - (this.viewportWidth - EDGE_SCROLL_ZONE)) / EDGE_SCROLL_ZONE;
      delta.x = -EDGE_SCROLL_SPEED * factor;
    }

    // Top edge
    if (this.mousePos.y < EDGE_SCROLL_ZONE) {
      const factor = 1 - this.mousePos.y / EDGE_SCROLL_ZONE;
      delta.y = EDGE_SCROLL_SPEED * factor;
    }
    // Bottom edge
    else if (this.mousePos.y > this.viewportHeight - EDGE_SCROLL_ZONE) {
      const factor = (this.mousePos.y - (this.viewportHeight - EDGE_SCROLL_ZONE)) / EDGE_SCROLL_ZONE;
      delta.y = -EDGE_SCROLL_SPEED * factor;
    }

    return delta;
  }

  /**
   * Calculate arrow key pan delta
   */
  private calculateArrowKeyDelta(): Point {
    const delta = { x: 0, y: 0 };

    if (this.arrowKeys.ArrowLeft) delta.x += ARROW_KEY_SPEED;
    if (this.arrowKeys.ArrowRight) delta.x -= ARROW_KEY_SPEED;
    if (this.arrowKeys.ArrowUp) delta.y += ARROW_KEY_SPEED;
    if (this.arrowKeys.ArrowDown) delta.y -= ARROW_KEY_SPEED;

    return delta;
  }

  // ============================================================================
  // Constraints
  // ============================================================================

  /**
   * Apply camera constraints:
   * - Horizontal: Allow infinite movement (wrapping handled by renderer)
   * - Vertical: Clamp to map bounds
   */
  private applyConstraints(): void {
    if (this.mapWorldHeight === 0) return;

    // Horizontal: NO constraints - camera.x can be any value
    // Wrapping is handled by the renderer

    // Vertical: Clamp to map bounds
    const scaledMapHeight = this.mapWorldHeight * this._scale;
    const minY = this.viewportHeight - scaledMapHeight;
    const maxY = 0;

    this.y = Math.max(minY, Math.min(maxY, this.y));
  }

  // ============================================================================
  // Coordinate Conversion
  // ============================================================================

  /**
   * Center camera on a specific world position
   */
  centerOn(worldX: number, worldY: number): void {
    this.x = this.viewportWidth / 2 - worldX * this._scale;
    this.y = this.viewportHeight / 2 - worldY * this._scale;
    this.applyConstraints();
  }

  /**
   * Convert screen coordinates to world coordinates
   * Accounts for horizontal wrapping
   */
  screenToWorld(screenX: number, screenY: number): Point {
    return {
      x: (screenX - this.x) / this._scale,
      y: (screenY - this.y) / this._scale,
    };
  }

  /**
   * Convert world coordinates to screen coordinates
   */
  worldToScreen(worldX: number, worldY: number): Point {
    return {
      x: worldX * this._scale + this.x,
      y: worldY * this._scale + this.y,
    };
  }

  /**
   * Get the normalized camera X position for rendering
   * This handles the wrapping calculation
   */
  getNormalizedX(): number {
    if (this.mapWorldWidth === 0) return this.x;
    const scaledMapWidth = this.mapWorldWidth * this._scale;
    // Normalize to [0, scaledMapWidth)
    return ((this.x % scaledMapWidth) + scaledMapWidth) % scaledMapWidth;
  }
}
