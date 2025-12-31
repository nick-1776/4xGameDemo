# 4X Strategy Game

A procedurally generated hex-based strategy game inspired by Civilization 5 and Endless Legend.

## Current Features

- Procedurally generated hex-based maps with natural terrain
- Multiple terrain types: ocean, coast, plains, grassland, forest, hills, mountains
- **Advanced camera controls:**
  - Horizontal map wrapping (cylindrical - no east/west edges)
  - Vertical clamping (hard stops at north/south edges)
  - Multiple pan methods: drag, edge scrolling, arrow keys
  - Drag inertia with smooth deceleration
  - Center-based zoom (not cursor-based)
  - All tuning values exposed as named constants
- Clean architecture separating game logic from rendering

## Getting Started

```bash
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

## Architecture

The codebase is organized with a clean separation of concerns:

### Core (Game Logic)
Pure game data and logic, completely independent of rendering:

- **`GameMap`** - Main map container, manages all tiles
- **`Tile`** - Individual map tile with terrain type
- **`MapGenerator`** - Procedural generation using simplex noise
- **`Terrain`** - Terrain type definitions and configurations

### Rendering (Display)
PixiJS-based rendering layer that reads from core classes:

- **`MapRenderer`** - Renders the map using PixiJS
- **`Camera`** - Handles viewport panning and zooming

### Utils
Shared utilities used by both core and rendering:

- **`HexMath`** - Hex coordinate system (axial coordinates)
  - Coordinate conversions (hex ↔ pixel)
  - Hex geometry (corners, neighbors, distance)
  - Uses axial coordinates (q, r) for efficiency

## Technical Details

### Hex Coordinate System

We use **axial coordinates** (q, r) for hex representation:
- More memory-efficient than cube coordinates
- Still allows easy neighbor finding and distance calculations
- See: https://www.redblobgames.com/grids/hexagons/

### Map Generation

Uses layered simplex noise for natural terrain:
1. Multiple octaves at different frequencies create realistic landmasses
2. Elevation determines base terrain type
3. Moisture variation creates terrain diversity
4. Post-processing adds proper coastlines

### Camera Controls

**Panning** (three methods):
1. **Click and drag**: Drag anywhere with inertia on release
2. **Edge scrolling**: Move mouse to within 20px of screen edge
3. **Arrow keys**: Hold arrow keys to pan

**Zoom**:
- Mouse wheel zooms toward screen center (not cursor)
- Min zoom: Half the map height visible
- Max zoom: 2.0x scale

**Map Behavior**:
- Horizontal: Cylindrical wrapping (no east/west edges)
- Vertical: Hard stops at north/south edges

**Implementation**:
- Three-container rendering for seamless wrapping
- Camera X can be infinite (no normalization)
- Normalized only for rendering calculations
- All tuning constants at top of `Camera.ts`

## Project Structure

```
src/
├── core/           # Game logic (no rendering dependencies)
│   ├── GameMap.ts
│   ├── Tile.ts
│   ├── Terrain.ts
│   └── MapGenerator.ts
├── rendering/      # PixiJS rendering layer
│   ├── MapRenderer.ts
│   └── Camera.ts
├── utils/          # Shared utilities
│   └── HexMath.ts
└── main.ts         # Entry point
```

## Future Expansion

The architecture supports adding:
- Units and movement
- Cities and buildings
- Resources and terrain improvements
- Turn-based gameplay
- AI players
- Multiplayer (map is serializable)
- Save/load system

The separation between core logic and rendering means you can:
- Run headless simulations
- Test game logic without graphics
- Swap renderers if needed
- Serialize game state to JSON
