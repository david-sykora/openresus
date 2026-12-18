import { assertSweepConfig, assertTime } from "./sweep-config.js";
import { eraseAll, eraseSpan } from "./sweep-erase.js";
import { markerDelayMs, placeMarkers } from "./sweep-markers.js";
import {
  sampleIndexAtOrAfter,
  sampleIndexAtOrBefore,
  sweepPeriodMs,
  sweepSpeedPxPerMs,
  travelledPx,
  valueToY,
} from "./sweep-math.js";
import { buildPolylines } from "./sweep-polyline.js";
import { fetchSamples, firstIndexOf } from "./sweep-samples.js";

import type {
  FillCommand,
  SweepCommand,
  SweepConfig,
  SweepPlan,
  SweepState,
} from "./sweep-types.js";

/**
 * A moved-on write point may not reach its own previous trace; beyond that the sweep is redrawn.
 * With markers the limit is lower: a marker is drawn after the erase of its frame, so the
 * erase of that frame must not reach a glyph, which lies up to the gap and the marker delay behind the head.
 */
function needsFullRedraw(
  config: SweepConfig,
  previous: SweepState | undefined,
  nowMs: number,
): boolean {
  if (previous === undefined || previous.disconnected || nowMs < previous.nowMs) {
    return true;
  }
  const speed = sweepSpeedPxPerMs(config);
  const moved = (nowMs - previous.nowMs) * speed;
  const markerReach =
    config.markers === undefined ? 0 : config.eraseGapPx + markerDelayMs(config) * speed;
  return moved >= config.rect.width - config.eraseGapPx - markerReach;
}

function planDisconnected(
  config: SweepConfig,
  previous: SweepState | undefined,
): readonly SweepCommand[] {
  if (previous?.disconnected === true) {
    return [];
  }
  const { x, width } = config.rect;
  return [
    eraseAll(config),
    {
      kind: "dashedLine",
      x1: x,
      x2: x + width,
      y: valueToY(config, 0),
      dash: config.baseline.dash,
      lineWidth: config.baseline.lineWidth,
      colour: config.baseline.colour,
    },
  ];
}

function planIncremental(
  config: SweepConfig,
  previous: SweepState,
  nowMs: number,
  lastIndex: number,
): readonly SweepCommand[] {
  const gap = config.eraseGapPx;
  const commands: SweepCommand[] = [
    ...eraseSpan(
      config,
      travelledPx(config, previous.nowMs) + gap,
      travelledPx(config, nowMs) + gap,
    ),
  ];
  const from = Math.max(previous.lastIndex, firstIndexOf(config));
  if (lastIndex > from) {
    commands.push(
      ...buildPolylines(config, from, fetchSamples(config, from, lastIndex - from + 1)),
    );
  }
  const delay = markerDelayMs(config);
  for (const marker of placeMarkers(config, previous.nowMs - delay, nowMs - delay)) {
    commands.push(marker.command);
  }
  return commands;
}

/**
 * Markers of a full redraw, drawn on top of the whole trace and cut as the
 * erase bar cuts them frame by frame. The head's sweep (`current`) loses what
 * the erase bar has wrapped round to the left edge; the sweep before it
 * (`earlier`) keeps only what is right of the erase gap; older sweeps keep
 * nothing. A marker is drawn `markerDelayMs` after its time, behind the head
 * and the trace under it, so these glyphs lie over the trace in every frame schedule.
 */
interface MarkerLayers {
  readonly earlier: readonly SweepCommand[];
  readonly current: readonly SweepCommand[];
}

function cutAt(config: SweepConfig, localPx: number): number | undefined {
  return localPx > 0 ? config.rect.x + localPx : undefined;
}

function planMarkerLayers(config: SweepConfig, nowMs: number): MarkerLayers {
  const { width } = config.rect;
  const delay = markerDelayMs(config);
  const placed = placeMarkers(config, nowMs - delay - sweepPeriodMs(config), nowMs - delay);
  const head = travelledPx(config, nowMs);
  const headLap = Math.floor(head / width);
  const erasedAhead = head - headLap * width + config.eraseGapPx;
  const fill = (command: FillCommand, fromX: number | undefined): FillCommand =>
    fromX === undefined ? command : { ...command, fromX };
  return {
    earlier:
      erasedAhead >= width
        ? []
        : placed
            .filter((marker) => marker.lap === headLap - 1)
            .map((marker) => fill(marker.command, cutAt(config, erasedAhead))),
    current: placed
      .filter((marker) => marker.lap === headLap)
      .map((marker) => fill(marker.command, cutAt(config, erasedAhead - width))),
  };
}

/** The trace of a full redraw: the older sweep up to the head, and the newest samples that may reach into the gap. */
interface TraceLayers {
  readonly older: readonly SweepCommand[];
  readonly newest: readonly SweepCommand[];
}

function planTraceLayers(config: SweepConfig, nowMs: number, lastIndex: number): TraceLayers {
  const speed = sweepSpeedPxPerMs(config);
  const startMs = nowMs - (config.rect.width - config.eraseGapPx / 2) / speed;
  const from = Math.max(firstIndexOf(config), sampleIndexAtOrAfter(startMs, config.sampleRateHz));
  if (lastIndex <= from) {
    return { older: [], newest: [] };
  }
  const values = fetchSamples(config, from, lastIndex - from + 1);
  const splitMs = nowMs - config.lineWidth / speed;
  const split = Math.min(
    Math.max(sampleIndexAtOrBefore(splitMs, config.sampleRateHz), from),
    lastIndex,
  );
  return {
    older: buildPolylines(config, from, values.slice(0, split - from + 1)),
    newest: buildPolylines(config, split, values.slice(split - from)),
  };
}

/**
 * Draws the picture a long run of frames would have left: the older sweep
 * from just inside the erase gap up to the head, the gap erased, and the
 * newest samples (the ones that may reach into the gap) drawn after the erase.
 * The older sweep starts half a gap behind the erase edge, so everything it
 * draws left of that edge is cut by the erase, as in the frame-by-frame case.
 */
function planFull(config: SweepConfig, nowMs: number, lastIndex: number): readonly SweepCommand[] {
  const markers = planMarkerLayers(config, nowMs);
  const trace = planTraceLayers(config, nowMs, lastIndex);
  const head = travelledPx(config, nowMs);
  return [
    eraseAll(config),
    ...trace.older,
    ...eraseSpan(config, head, head + config.eraseGapPx),
    ...markers.earlier,
    ...markers.current,
    ...trace.newest,
  ];
}

/**
 * Plans the drawing for one frame of an erase-bar sweep: what to draw for the
 * time since the previous frame.
 *
 * The write point is at `((nowMs - originMs) * speed) mod width`. A gap of
 * `eraseGapPx` moves ahead of it and erases the previous sweep; the trace
 * behind it is drawn from the samples of every sample interval since the last
 * frame. Samples come from `config.sample` only, so the result depends on the
 * time and not on the frame schedule: any series of frames that ends at the
 * same time leaves the same picture. Without a `previous` state, after a
 * change of channel, backwards time, or a jump of nearly a whole sweep (for
 * example a hidden tab) the sweep is redrawn in full from the samples.
 *
 * When `config.disconnected` is set, only the dashed baseline is drawn, once.
 *
 * Commands use the same coordinates as `config.rect`. Times before
 * `config.originMs` count as `originMs`.
 *
 * @param config - The sweep channel.
 * @param previous - The `state` of the previous plan of this channel, or `undefined` for the first frame (and after anything that cleared the surface).
 * @param nowMs - Current time from the injected clock, in ms.
 * @throws SweepError `INVALID_CONFIG`, `INVALID_TIME` or `INVALID_SAMPLES`.
 */
export function planSweep(
  config: SweepConfig,
  previous: SweepState | undefined,
  nowMs: number,
): SweepPlan {
  assertSweepConfig(config);
  assertTime(nowMs);
  const time = Math.max(nowMs, config.originMs);
  const lastIndex = Math.max(
    sampleIndexAtOrBefore(time, config.sampleRateHz),
    firstIndexOf(config) - 1,
  );
  const state: SweepState = { nowMs: time, lastIndex, disconnected: config.disconnected };
  if (config.disconnected) {
    return { commands: planDisconnected(config, previous), state };
  }
  if (previous === undefined || needsFullRedraw(config, previous, time)) {
    return { commands: planFull(config, time, lastIndex), state };
  }
  return { commands: planIncremental(config, previous, time, lastIndex), state };
}
