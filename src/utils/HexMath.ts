/**
 * Hex coordinate utilities using Axial coordinate system.
 *
 * Axial coordinates use two axes (q, r) instead of three. This is more memory-efficient
 * than cube coordinates while still allowing easy distance calculations and neighbor finding.
 *
 * Resources:
 * - https://www.redblobgames.com/grids/hexagons/
 */

export interface HexCoord {
  q: number; // column
  r: number; // row
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Layout configuration for hex rendering.
 * For pointy-top hexes, we need specific angle and size calculations.
 */
export class HexLayout {
  readonly size: number;
  readonly origin: Point;

  // Pointy-top orientation vectors
  // These define how to convert from hex coordinates to pixel coordinates
  private readonly f0 = Math.sqrt(3.0);
  private readonly f1 = Math.sqrt(3.0) / 2.0;
  private readonly f2 = 0.0;
  private readonly f3 = 3.0 / 2.0;

  // Inverse matrix for pixel-to-hex conversion
  private readonly b0 = Math.sqrt(3.0) / 3.0;
  private readonly b1 = -1.0 / 3.0;
  private readonly b2 = 0.0;
  private readonly b3 = 2.0 / 3.0;

  // Pre-calculated corner offsets (cached for performance)
  private readonly cornerOffsets: Point[];

  constructor(size: number, origin: Point = { x: 0, y: 0 }) {
    this.size = size;
    this.origin = origin;

    // Pre-calculate corner offsets for pointy-top hexes
    this.cornerOffsets = new Array(6);
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i - Math.PI / 6; // -30 degrees offset for pointy-top
      this.cornerOffsets[i] = {
        x: size * Math.cos(angle),
        y: size * Math.sin(angle),
      };
    }
  }

  /**
   * Convert hex coordinates to pixel coordinates (center of hex)
   */
  hexToPixel(hex: HexCoord): Point {
    const x = (this.f0 * hex.q + this.f1 * hex.r) * this.size;
    const y = (this.f2 * hex.q + this.f3 * hex.r) * this.size;
    return { x: x + this.origin.x, y: y + this.origin.y };
  }

  /**
   * Convert pixel coordinates to hex coordinates
   */
  pixelToHex(point: Point): HexCoord {
    const pt = { x: (point.x - this.origin.x) / this.size, y: (point.y - this.origin.y) / this.size };
    const q = this.b0 * pt.x + this.b1 * pt.y;
    const r = this.b2 * pt.x + this.b3 * pt.y;
    return this.roundHex({ q, r });
  }

  /**
   * Round fractional hex coordinates to the nearest hex
   */
  private roundHex(hex: HexCoord): HexCoord {
    // Convert to cube coordinates for rounding
    const s = -hex.q - hex.r;
    let q = Math.round(hex.q);
    let r = Math.round(hex.r);
    let sRound = Math.round(s);

    const qDiff = Math.abs(q - hex.q);
    const rDiff = Math.abs(r - hex.r);
    const sDiff = Math.abs(sRound - s);

    // Reset the component with the largest rounding error
    if (qDiff > rDiff && qDiff > sDiff) {
      q = -r - sRound;
    } else if (rDiff > sDiff) {
      r = -q - sRound;
    }

    return { q, r };
  }

  /**
   * Get the corner points of a hex for rendering
   */
  getCorners(hex: HexCoord): Point[] {
    const center = this.hexToPixel(hex);
    const corners: Point[] = new Array(6);

    // Use pre-calculated corner offsets for performance
    for (let i = 0; i < 6; i++) {
      corners[i] = {
        x: center.x + this.cornerOffsets[i].x,
        y: center.y + this.cornerOffsets[i].y,
      };
    }

    return corners;
  }
}

/**
 * Get the six neighboring hexes of a given hex
 */
export function getNeighbors(hex: HexCoord): HexCoord[] {
  const directions = [
    { q: 1, r: 0 },   // East
    { q: 1, r: -1 },  // Northeast
    { q: 0, r: -1 },  // Northwest
    { q: -1, r: 0 },  // West
    { q: -1, r: 1 },  // Southwest
    { q: 0, r: 1 },   // Southeast
  ];

  return directions.map(dir => ({
    q: hex.q + dir.q,
    r: hex.r + dir.r,
  }));
}

/**
 * Calculate distance between two hexes
 */
export function hexDistance(a: HexCoord, b: HexCoord): number {
  // Convert to cube coordinates for easier distance calculation
  const aq = a.q;
  const ar = a.r;
  const as = -a.q - a.r;

  const bq = b.q;
  const br = b.r;
  const bs = -b.q - b.r;

  return Math.max(Math.abs(aq - bq), Math.abs(ar - br), Math.abs(as - bs));
}

/**
 * Create a coordinate key for storing hexes in maps
 */
export function hexKey(hex: HexCoord): string {
  return `${hex.q},${hex.r}`;
}
