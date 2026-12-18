import { LandingPicturesError } from "./landing-pictures-error.js";
import { setValue, valueAt } from "./typed-array.js";

/**
 * How far each pixel of a picture is from the colour of its background, 0 to 255 (the largest
 * difference of one colour channel); a transparent pixel has the distance 0. One byte per pixel, row
 * by row from the top left.
 */
export interface DistanceMask {
  readonly width: number;
  readonly height: number;
  readonly distance: Uint8Array;
}

/** How the background is made transparent. */
export interface BackgroundOptions {
  /** A pixel is background when its distance to the background colour is at most this. */
  readonly tolerance: number;
  /**
   * Pixels of the art that touch the background within this distance (in pixels) are made
   * transparent too: the border of an anti-aliased edge still carries the colour of the background.
   */
  readonly cutPx: number;
  /** The edge is soft over this many pixels, 0 to 2: the alpha grows from 0 to 255 over them. */
  readonly softPx: number;
  /**
   * A region of background that does not touch the edge of the picture, for example the opening of
   * a handle, is background too when it has at least this many pixels; smaller ones (the white of a
   * letter) stay. `Infinity` leaves every enclosed region as it is.
   */
  readonly minEnclosedPixels: number;
}

/** The largest soft edge, in pixels. */
export const MAX_SOFT_EDGE_PX = 2;

const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function validate(mask: DistanceMask, options: BackgroundOptions): void {
  const { width, height, distance } = mask;
  if (width < 1 || height < 1 || distance.length !== width * height) {
    throw new LandingPicturesError(
      `The distance mask of ${String(width)} x ${String(height)} pixels has ${String(distance.length)} values.`,
    );
  }
  if (
    options.softPx < 0 ||
    options.softPx > MAX_SOFT_EDGE_PX ||
    !Number.isInteger(options.softPx)
  ) {
    throw new LandingPicturesError(
      `The soft edge is 0 to ${String(MAX_SOFT_EDGE_PX)} whole pixels, got ${String(options.softPx)}.`,
    );
  }
  if (!Number.isInteger(options.cutPx) || options.cutPx < 0) {
    throw new LandingPicturesError(
      `The cut is a whole number of pixels, got ${String(options.cutPx)}.`,
    );
  }
}

/** The pixels next to `index` that are inside the picture, as indexes. */
function neighboursOf(index: number, width: number, height: number): readonly number[] {
  const x = index % width;
  const y = (index - x) / width;
  return NEIGHBOURS.map(([dx, dy]): [number, number] => [x + dx, y + dy])
    .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < width && ny < height)
    .map(([nx, ny]) => ny * width + nx);
}

/** Whether a pixel is on the edge of the picture. */
function onEdge(index: number, width: number, height: number): boolean {
  const x = index % width;
  const y = (index - x) / width;
  return x === 0 || y === 0 || x === width - 1 || y === height - 1;
}

/** The buffers the search for regions of background works in. */
interface Search {
  readonly mask: DistanceMask;
  readonly tolerance: number;
  /** 1 for a pixel that was visited. */
  readonly seen: Uint8Array;
  /** The pixels of the region that is being collected, in the order they were found. */
  readonly queue: Int32Array;
}

/** What a region of background looks like: how many pixels and whether it touches the edge of the picture. */
interface Region {
  readonly size: number;
  readonly touchesEdge: boolean;
}

/** Collects the region of background pixels (4-connected) that `start` belongs to into `search.queue`. */
function collectRegion(search: Search, start: number): Region {
  const { width, height, distance } = search.mask;
  const { seen, queue, tolerance } = search;
  let head = 0;
  let tail = 0;
  let touchesEdge = false;
  setValue(queue, tail, start);
  tail += 1;
  setValue(seen, start, 1);
  while (head < tail) {
    const index = valueAt(queue, head);
    head += 1;
    touchesEdge ||= onEdge(index, width, height);
    for (const next of neighboursOf(index, width, height)) {
      if (valueAt(seen, next) === 0 && valueAt(distance, next) <= tolerance) {
        setValue(seen, next, 1);
        setValue(queue, tail, next);
        tail += 1;
      }
    }
  }
  return { size: tail, touchesEdge };
}

/** 1 for every pixel that belongs to a region of background that is kept as background. */
function backgroundRegions(mask: DistanceMask, options: BackgroundOptions): Uint8Array {
  const size = mask.width * mask.height;
  const search: Search = {
    mask,
    tolerance: options.tolerance,
    seen: new Uint8Array(size),
    queue: new Int32Array(size),
  };
  const background = new Uint8Array(size);
  for (let start = 0; start < size; start += 1) {
    if (valueAt(search.seen, start) === 0 && valueAt(mask.distance, start) <= options.tolerance) {
      const region = collectRegion(search, start);
      if (region.touchesEdge || region.size >= options.minEnclosedPixels) {
        for (let item = 0; item < region.size; item += 1) {
          setValue(background, valueAt(search.queue, item), 1);
        }
      }
    }
  }
  return background;
}

/** The distance of every pixel to the nearest background pixel, in steps of 1 px, capped at `limit + 1`. */
function stepsFromBackground(
  background: Uint8Array,
  width: number,
  height: number,
  limit: number,
): Uint8Array {
  const steps = new Uint8Array(background.length).fill(limit + 1);
  let frontier: number[] = [];
  background.forEach((value, index) => {
    if (value === 1) {
      setValue(steps, index, 0);
      frontier.push(index);
    }
  });
  for (let step = 1; step <= limit && frontier.length > 0; step += 1) {
    const next: number[] = [];
    for (const index of frontier) {
      for (const neighbour of neighboursOf(index, width, height)) {
        if (valueAt(steps, neighbour) > step) {
          setValue(steps, neighbour, step);
          next.push(neighbour);
        }
      }
    }
    frontier = next;
  }
  return steps;
}

/** The alpha of a pixel that is `step` pixels from the background. */
function alphaAt(step: number, options: BackgroundOptions): number {
  if (step <= options.cutPx) {
    return 0;
  }
  if (step > options.cutPx + options.softPx) {
    return 255;
  }
  return Math.round(((step - options.cutPx) / (options.softPx + 1)) * 255);
}

/**
 * The alpha channel that makes the background of a picture transparent: the area whose
 * colour is the background colour and that is connected to the edge of the picture (and the large
 * enclosed areas, see `minEnclosedPixels`) gets alpha 0; the pixels of the art that touch it within
 * `cutPx` pixels too, and the next `softPx` pixels grow to 255 in even steps. Everything farther
 * inside keeps alpha 255, so the art is not touched.
 *
 * @returns One alpha byte per pixel, in the order of the mask.
 * @throws {LandingPicturesError} When the mask or an option is invalid.
 */
export function backgroundAlpha(mask: DistanceMask, options: BackgroundOptions): Uint8Array {
  validate(mask, options);
  const reach = options.cutPx + options.softPx;
  const steps = stepsFromBackground(
    backgroundRegions(mask, options),
    mask.width,
    mask.height,
    reach,
  );
  return steps.map((step) => alphaAt(step, options));
}
