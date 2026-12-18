import type { SweepPoint } from "./sweep-types.js";

/**
 * Keeps the part of a polygon at or right of a vertical line (one step of
 * Sutherland-Hodgman clipping). Returns no points when nothing is left.
 */
export function clipPolygonRight(
  points: readonly SweepPoint[],
  minX: number,
): readonly SweepPoint[] {
  const clipped: SweepPoint[] = [];
  for (const [index, current] of points.entries()) {
    const previous = points[(index + points.length - 1) % points.length];
    if (previous === undefined) {
      continue;
    }
    const currentIn = current.x >= minX;
    const previousIn = previous.x >= minX;
    if (currentIn !== previousIn) {
      const fraction = (minX - previous.x) / (current.x - previous.x);
      clipped.push({ x: minX, y: previous.y + fraction * (current.y - previous.y) });
    }
    if (currentIn) {
      clipped.push(current);
    }
  }
  return clipped;
}
