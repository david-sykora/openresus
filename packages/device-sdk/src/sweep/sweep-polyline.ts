import { sampleTimeMs, travelledPx, valueToY } from "./sweep-math.js";

import type { PolylineCommand, SweepConfig, SweepPoint } from "./sweep-types.js";

/** Local x (px from the rectangle's left edge) of an unwrapped position inside sweep number `lap`. */
function localX(unwrappedPx: number, lap: number, width: number): number {
  return Math.min(Math.max(unwrappedPx - lap * width, 0), width);
}

function isVisible(points: readonly SweepPoint[]): boolean {
  const [first, second] = points;
  if (first === undefined || second === undefined) {
    return false;
  }
  return points.length > 2 || first.x !== second.x || first.y !== second.y;
}

/**
 * Turns consecutive waveform samples into polylines in the rectangle's
 * coordinates. Position follows time (`travelledPx`), so the points depend on
 * the sample index only, never on when a frame happens. A segment that crosses
 * the right edge is cut there (the value at the edge is interpolated) and the
 * rest continues at the left edge as a new polyline.
 *
 * @param config - The sweep channel.
 * @param startIndex - Grid index of `values[0]`.
 * @param values - Consecutive samples, at least two to get a polyline.
 */
export function buildPolylines(
  config: SweepConfig,
  startIndex: number,
  values: readonly number[],
): readonly PolylineCommand[] {
  const { x: left, width } = config.rect;
  const runs: PolylineCommand[] = [];
  let points: SweepPoint[] = [];
  let lap = 0;
  let previousU = 0;
  let previousY = 0;

  const flush = (): void => {
    if (isVisible(points)) {
      runs.push({ kind: "polyline", points, lineWidth: config.lineWidth, colour: config.colour });
    }
  };

  for (const [offset, value] of values.entries()) {
    const u = travelledPx(config, sampleTimeMs(startIndex + offset, config.sampleRateHz));
    const y = valueToY(config, value);
    const nextLap = Math.floor(u / width);
    if (offset === 0) {
      lap = nextLap;
      points = [{ x: left + localX(u, lap, width), y }];
    } else {
      while (lap < nextLap) {
        const fraction = ((lap + 1) * width - previousU) / (u - previousU);
        const edgeY = previousY + fraction * (y - previousY);
        points.push({ x: left + width, y: edgeY });
        flush();
        lap += 1;
        points = [{ x: left, y: edgeY }];
      }
      const last = points.at(-1);
      const x = left + localX(u, lap, width);
      // A sample that sits exactly on the wrap edge repeats the point the new run starts with.
      if (last?.x !== x || last.y !== y) {
        points.push({ x, y });
      }
    }
    previousU = u;
    previousY = y;
  }
  flush();
  return runs;
}
