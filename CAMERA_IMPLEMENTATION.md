# Camera System - Cylindrical Map with Advanced Controls

## Overview

The camera system implements a fully-featured game camera with:
- **Horizontal wrapping**: Cylindrical map (no east/west edges)
- **Vertical clamping**: Hard stops at north/south edges
- **Multiple pan methods**: Drag, edge scrolling, arrow keys
- **Center-based zoom**: Zooms toward screen center (not cursor)
- **Drag inertia**: Smooth momentum after drag release
- **Tunable parameters**: All speeds and limits are named constants

## Horizontal Wrapping: Cylindrical Map

### The Challenge

Create a map that wraps seamlessly on the horizontal axis with no visible seam, pop, or jump. The map data is finite, but the visual and interaction experience should be infinite. The camera should never see "empty space" - tiles must always fill the viewport.

### The Solution

**Dynamic Tile Rendering with Wrapping**:
- Don't pre-render all tiles - only render what's visible in the current viewport
- Each frame, calculate which tiles should be visible based on camera position
- For each tile, check if it should appear at its original position OR at wrapped positions (left/right)
- Render tiles at all visible positions (a tile may appear multiple times if at the wrap seam)

**Key Insight**: Instead of trying to move containers around (which causes snapping), we recalculate and redraw tiles every frame based on what's visible. The camera position is continuous and unconstrained - the renderer adapts to it.

### Implementation Details

**Camera** (`Camera.ts`):
```typescript
// Camera.x can grow infinitely - completely unconstrained
this.x += dx;

// No normalization in the camera - it stays continuous
// This ensures smooth panning with no snapping
```

**Renderer** (`MapRenderer.ts:107-138`):
```typescript
// Every frame: calculate which tiles are visible
const viewportBounds = this.getViewportBounds(); // In world space

for (const tile of allTiles) {
  const tileWorldPos = this.hexLayout.hexToPixel(tile.coord);

  // Check all possible wrapped positions
  const wrappedPositions = [
    tileWorldPos.x,                      // Original
    tileWorldPos.x - this.mapWorldWidth, // Wrapped left
    tileWorldPos.x + this.mapWorldWidth, // Wrapped right
  ];

  for (const wrappedX of wrappedPositions) {
    if (this.isTileVisible(wrappedX, tileWorldPos.y, viewportBounds)) {
      this.renderTileAt(tile, wrappedX, tileWorldPos.y);
    }
  }
}
```

This creates perfect seamless wrapping because:
1. Camera position is completely continuous (no modulo operations)
2. Tiles are rendered wherever they're visible (original or wrapped positions)
3. As you pan, tiles smoothly appear/disappear at wrapped positions
4. No container positioning - just pure coordinate math
5. The viewport is always filled with tiles - no empty space possible

## Panning Methods

### 1. Click and Drag
- Click anywhere and drag to pan
- Velocity is tracked during drag
- On release, inertia continues the motion with friction

### 2. Edge Scrolling
- Move mouse within 20px of screen edge to pan
- Pan speed scales with distance to edge (closer = faster)
- Max speed: 8 pixels/frame
- Stops when mouse leaves edge zone or viewport

### 3. Arrow Keys
- Hold arrow keys to pan
- Fixed speed: 6 pixels/frame
- Works independently of mouse

**Priority**: Drag > Edge Scroll = Arrow Keys. Drag stops all other pan methods.

## Drag Inertia

After releasing a drag, the map drifts smoothly to a stop:

```typescript
// On drag release
if (speed > 1) {
  this.inertiaVelocity = { ...this.dragVelocity };
  this.hasInertia = true;
}

// Every frame
this.x += this.inertiaVelocity.x;
this.y += this.inertiaVelocity.y;
this.inertiaVelocity.x *= INERTIA_FRICTION; // 0.92
```

Friction coefficient of 0.92 gives approximately 200ms of drift. Inertia stops when:
- Speed drops below 0.1 pixels/frame
- User starts dragging, edge scrolling, or arrow key panning

## Zooming

**Center-Based, Not Cursor-Based**:
```typescript
// Get screen center (NOT mouse position)
const centerX = this.viewportWidth / 2;
const centerY = this.viewportHeight / 2;

// Calculate world position at center before zoom
const worldX = (centerX - this.x) / this._scale;
const worldY = (centerY - this.y) / this._scale;

// Update scale
this._scale = newScale;

// Recalculate camera position to keep same world point at center
this.x = centerX - worldX * this._scale;
this.y = centerY - worldY * this._scale;
```

This keeps the center of the screen fixed during zoom, which feels natural for strategic games.

**Zoom Limits**:
- **Minimum zoom (zoom out)**: Half the map height fits in viewport
- **Maximum zoom (zoom in)**: 2.0x scale

## Vertical Clamping

No wrapping on the vertical axis - the map has hard edges:

```typescript
const scaledMapHeight = this.mapWorldHeight * this._scale;
const minY = this.viewportHeight - scaledMapHeight;
const maxY = 0;
this.y = Math.max(minY, Math.min(maxY, this.y));
```

This ensures:
- Can't pan past the top edge (maxY = 0)
- Can't pan past the bottom edge (minY = viewport height - map height)
- Map always fills the viewport vertically

## Update Loop

The camera updates every frame via `requestAnimationFrame`:

```typescript
update(deltaTime: number): void {
  // 1. Apply edge scrolling (if mouse near edge)
  // 2. Apply arrow key panning (if keys held)
  // 3. Apply inertia (if active)
  // 4. Apply constraints (vertical clamping only)
}
```

The renderer calls `camera.update()` every frame, then updates container positions.

## Tuning Constants

All values are defined at the top of `Camera.ts` for easy tweaking:

```typescript
EDGE_SCROLL_ZONE = 20           // Pixels from edge
EDGE_SCROLL_SPEED = 8           // Max pixels per frame
ARROW_KEY_SPEED = 6             // Pixels per frame
INERTIA_FRICTION = 0.92         // 0-1, higher = more friction
ZOOM_SPEED = 0.1                // Zoom change per scroll notch
MAX_ZOOM_IN = 2.0               // Maximum zoom level
MAX_ZOOM_OUT_MAP_FRACTION = 0.5 // 0.5 = half map height visible
```

## Event Handling

**MapRenderer** (`MapRenderer.ts:197-247`) sets up all event listeners:

| Event | Action |
|-------|--------|
| `mousedown` | Start drag pan |
| `mousemove` | Update drag + track position for edge scroll |
| `mouseup` | End drag (triggers inertia) |
| `mouseleave` | End drag + disable edge scroll |
| `mouseenter` | Enable edge scroll |
| `wheel` | Zoom (center-based) |
| `keydown` | Track arrow key state |
| `keyup` | Release arrow key state |
| `resize` | Update viewport dimensions |

## Testing the Implementation

### Horizontal Wrapping
1. Pan continuously to the right
2. You should never see an edge - the map loops seamlessly
3. Watch as landmarks reappear after one full loop
4. No popping, snapping, or visible seam

### Vertical Clamping
1. Try to pan past the top - you can't
2. Try to pan past the bottom - you can't
3. Zoom out and verify the map always fills the viewport

### Drag Inertia
1. Drag quickly and release
2. Map should drift smoothly to a stop
3. Inertia should stop immediately if you start any other pan method

### Edge Scrolling
1. Move mouse to within 20px of any screen edge
2. Map should pan in that direction
3. Speed should increase as you get closer to edge

### Arrow Keys
1. Hold an arrow key - map should pan
2. Combine with drag or edge scroll - should work independently

### Zoom
1. Scroll wheel to zoom
2. Verify it zooms toward screen center (not cursor)
3. Zoom out to minimum - half the map should be visible
4. Zoom in to maximum - hexes should be large but readable

## Architecture Benefits

**Clean Separation**:
- **Camera**: Pure state and logic, no rendering code
- **Renderer**: Uses camera state to position containers
- **Map Data**: Completely unaware of camera or rendering

**Testable**:
- Can unit test camera constraints without PixiJS
- Can simulate panning/zooming without graphics
- Map generation independent of display

**Extensible**:
- Adding minimap: Read camera position and map bounds
- Adding fog of war: Render to all three containers consistently
- Adding network sync: Serialize camera position
- Adding replay: Record camera movements

## Performance Considerations

**Current Approach**: Dynamic rendering - only visible tiles are drawn each frame

**Pros**:
- Only renders what's visible (~100-500 hexes depending on zoom)
- Minimal memory footprint
- Perfect for any map size
- No pre-rendering overhead

**Cons**:
- Recreates graphics objects every frame
- May cause performance issues on very large maps or slow devices

**Future Optimizations**:
1. **Graphics Object Pooling**: Reuse Graphics objects instead of creating new ones
2. **Dirty Rectangle Tracking**: Only re-render when camera moves significantly
3. **Caching**: Cache rendered tiles and only update when needed
4. **LOD**: Simplify rendering when zoomed out

For maps up to 50×40, current approach is very performant (only ~200-400 hexes visible at typical zoom).
