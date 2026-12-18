/** A colour, each channel 0 to 255. */
export interface Rgb {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
}

/** Lightest channel a background must at least have to be keyed out: a white or near white backdrop. */
export const MIN_BACKGROUND_LIGHTNESS = 215;

/** Largest difference between two corners of the picture that still counts as one background. */
export const MAX_CORNER_SPREAD = 12;

/**
 * The colour of the backdrop of a picture, from the average colour of its four corners, or
 * `undefined` when the picture has none: the corners differ (the art ends at the edge) or are not
 * light. A picture that ends at its edge, like the MonitorC3 front, is not keyed out.
 */
export function backgroundKey(corners: readonly Rgb[]): Rgb | undefined {
  if (corners.length === 0) {
    return undefined;
  }
  const channels = (corner: Rgb): readonly number[] => [corner.red, corner.green, corner.blue];
  const all = corners.flatMap(channels);
  const spread = Math.max(...all) - Math.min(...all);
  if (Math.min(...all) < MIN_BACKGROUND_LIGHTNESS || spread > MAX_CORNER_SPREAD) {
    return undefined;
  }
  const mean = (pick: (corner: Rgb) => number): number =>
    Math.round(corners.reduce((sum, corner) => sum + pick(corner), 0) / corners.length);
  return { red: mean((c) => c.red), green: mean((c) => c.green), blue: mean((c) => c.blue) };
}
