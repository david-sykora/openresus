import { assertMarker, glyphWidthPx } from "./sweep-config.js";
import {
  sampleIndexAtOrAfter,
  sampleIndexAtOrBefore,
  sampleTimeMs,
  sweepSpeedPxPerMs,
  travelledPx,
  valueToY,
} from "./sweep-math.js";
import { fetchSamples, firstIndexOf } from "./sweep-samples.js";

import type { FillCommand, SweepConfig, SweepMarker, SweepPoint } from "./sweep-types.js";

/** How far around its time the trace is read to find the highest point under a marker, in ms. */
const LOOK_AROUND_MS = 40;

/**
 * How long after its time a marker is drawn, in ms. A marker goes on top of
 * the trace, so it waits until the trace has been drawn past everything the
 * glyph can touch: its widest allowed reach (`eraseGapPx`), the width of the
 * line, and one sample interval; and until the samples around it (40 ms) are
 * there. The delay is the same for every marker and every frame schedule, so
 * a marker is always drawn after the trace under it and never before.
 */
export function markerDelayMs(config: SweepConfig): number {
  const trackMs = (config.eraseGapPx + 2 * config.lineWidth) / sweepSpeedPxPerMs(config);
  return Math.max(LOOK_AROUND_MS, trackMs + 1000 / config.sampleRateHz);
}

/** A marker turned into a fill, with the sweep (lap) its time lies in. */
export interface PlacedMarker {
  /** Number of the sweep the marker belongs to: `floor(travelled px / width)`. */
  readonly lap: number;
  /** The glyph as a filled polygon in the rectangle's coordinates. */
  readonly command: FillCommand;
}

/** Where the trace is around a marker, as y in the rectangle's coordinates. */
interface TraceAround {
  /** The smallest y (highest point) within `LOOK_AROUND_MS` of the marker. */
  readonly highestY: number;
  /** The y of the drawn trace at the marker's time. */
  readonly atY: number;
}

function traceAround(config: SweepConfig, atMs: number): TraceAround {
  const rate = config.sampleRateHz;
  const first = firstIndexOf(config);
  const at = Math.max(sampleIndexAtOrBefore(atMs, rate), first);
  const low = Math.min(Math.max(sampleIndexAtOrAfter(atMs - LOOK_AROUND_MS, rate), first), at);
  const high = Math.max(sampleIndexAtOrBefore(atMs + LOOK_AROUND_MS, rate), at + 1);
  const values = fetchSamples(config, low, high - low + 1);
  const ys = values.map((value) => valueToY(config, value));
  const yAt = ys[at - low] ?? 0;
  const yNext = ys[at + 1 - low] ?? yAt;
  const behindMs = atMs - sampleTimeMs(at, rate);
  const fraction = behindMs <= 0 ? 0 : (behindMs * rate) / 1000;
  return { highestY: Math.min(...ys), atY: yAt + fraction * (yNext - yAt) };
}

/** The four corners of a box, clockwise from the top left. */
function boxPoints(left: number, top: number, width: number, height: number): SweepPoint[] {
  return [
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ];
}

function glyphPoints(
  config: SweepConfig,
  marker: SweepMarker,
  x: number,
  trace: TraceAround,
): readonly SweepPoint[] {
  const { glyph } = marker;
  // Rounding the left edge down keeps a glyph from reaching further right than half its width (rounded up).
  const left = Math.floor(x) - Math.floor(glyphWidthPx(glyph) / 2);
  switch (glyph.kind) {
    case "triangleDown": {
      const tipY = Math.round(trace.highestY) - glyph.offsetAboveTracePx;
      const top = tipY - glyph.heightPx;
      return [
        { x: left, y: top },
        { x: left + glyph.widthPx, y: top },
        { x: left + glyph.widthPx / 2, y: tipY },
      ];
    }
    case "verticalLine": {
      const bottom = glyph.centredOnTrace
        ? Math.round(trace.atY) + Math.floor(glyph.heightPx / 2)
        : Math.round(config.rect.y + config.mapping.baselineY);
      return boxPoints(left, bottom - glyph.heightPx, 1, glyph.heightPx);
    }
    case "bar":
      return boxPoints(
        left,
        Math.round(trace.atY) - Math.floor(glyph.heightPx / 2),
        glyph.widthPx,
        glyph.heightPx,
      );
  }
}

/**
 * Asks the marker source for the markers of `fromMs <= atMs < toMs` and turns
 * them into filled polygons, oldest first. The range is of marker times, not
 * of frame times: the caller shifts frame times back by `markerDelayMs`. The position follows the marker's
 * time only (`travelledPx`), the height follows the samples around it, so the
 * result never depends on when a frame happens. Times before `originMs` are
 * not asked for. A channel without a source has none.
 *
 * @throws SweepError `INVALID_MARKER` or `INVALID_SAMPLES`.
 */
export function placeMarkers(
  config: SweepConfig,
  fromMs: number,
  toMs: number,
): readonly PlacedMarker[] {
  const from = Math.max(fromMs, config.originMs);
  if (config.markers === undefined || !(toMs > from)) {
    return [];
  }
  const { x: left, width } = config.rect;
  return [...config.markers(from, toMs)]
    .sort((a, b) => a.atMs - b.atMs)
    .map((marker): PlacedMarker => {
      assertMarker(config, marker, from, toMs);
      const travelled = travelledPx(config, marker.atMs);
      const lap = Math.floor(travelled / width);
      const x = left + Math.min(Math.max(travelled - lap * width, 0), width);
      const points = glyphPoints(config, marker, x, traceAround(config, marker.atMs));
      return { lap, command: { kind: "fill", points, colour: marker.colour } };
    });
}
