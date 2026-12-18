/** A point in the plane. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** An axis-aligned bounding box given by its edges. */
export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** The smallest box containing `first` and all `rest` points. */
export function boundsOfPoints(first: Point, rest: readonly Point[]): Bounds {
  return rest.reduce<Bounds>(
    (box, point) => ({
      minX: Math.min(box.minX, point.x),
      minY: Math.min(box.minY, point.y),
      maxX: Math.max(box.maxX, point.x),
      maxY: Math.max(box.maxY, point.y),
    }),
    { minX: first.x, minY: first.y, maxX: first.x, maxY: first.y },
  );
}

/** The smallest box containing `first` and all `rest` boxes. */
export function unionBounds(first: Bounds, rest: readonly Bounds[]): Bounds {
  return rest.reduce<Bounds>(
    (box, other) => ({
      minX: Math.min(box.minX, other.minX),
      minY: Math.min(box.minY, other.minY),
      maxX: Math.max(box.maxX, other.maxX),
      maxY: Math.max(box.maxY, other.maxY),
    }),
    first,
  );
}
