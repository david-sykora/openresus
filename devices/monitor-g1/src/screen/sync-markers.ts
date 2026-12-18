import { createMemo } from "solid-js";

import type { SweepConfig, SweepGlyph, SweepMarkerSource } from "@openresus/device-sdk/sweep";
import type { IntrinsicBeatsBetween, PacingOverlay } from "@openresus/waveforms";

import { createBeatsReader, pacingOverlayOf, qrsPeaksBetween } from "../machine/index.js";
import { SCREEN_THEME } from "./theme.js";

import type { MachineContext } from "../machine/index.js";
import type { Accessor } from "solid-js";

/** The width of a sync marker in px (G1-SYN-003). */
export const SYNC_MARKER_WIDTH_PX = 16;

/** The height of a sync marker in px (G1-SYN-003). */
export const SYNC_MARKER_HEIGHT_PX = 10;

/**
 * The shape of a sync marker: a triangle pointing down, 16 px wide and 10 px high, whose tip lies on
 * the rest line of the marker layer and so its top edge on the top edge of the trace band
 * (G1-SYN-003); the layer places it with its centre on the R peak.
 */
export const SYNC_MARKER_GLYPH: SweepGlyph = {
  kind: "triangleDown",
  widthPx: SYNC_MARKER_WIDTH_PX,
  heightPx: SYNC_MARKER_HEIGHT_PX,
  offsetAboveTracePx: 0,
};

/** What the marker source reads at the moment a frame asks for markers. */
export interface SyncMarkerSources {
  /** The beats of the intrinsic rhythm of the latest snapshot, `undefined` before the first one. */
  readonly beats: () => IntrinsicBeatsBetween | undefined;
  /** The pacing overlay of the device's own pulses, `undefined` while it has delivered none (G1-SYN-004). */
  readonly pacing: () => PacingOverlay | undefined;
  /** The session time at which SYNC was switched on, `undefined` while it is off. */
  readonly syncSinceMs: () => number | undefined;
  /** The colour of the markers: the `sync` token (G1-SCR-018). */
  readonly colour: string;
}

/**
 * The markers of the QRS complexes that the device detects while SYNC is on (G1-SYN-003): one at the
 * R peak of each, the paced complexes of the device's own capturing pulses included (G1-SYN-004),
 * none before SYNC was switched on. The source is built from the beat schedule and the pulses
 * delivered so far, never from the state of the moment, so the same range always gives the same
 * markers and a full redraw reproduces them.
 *
 * @param sources - Where the source reads the beats, the pacing overlay and the time SYNC was switched on.
 * @returns The marker source of a sweep.
 */
export function syncMarkerSourceOf(sources: SyncMarkerSources): SweepMarkerSource {
  return (fromMs, toMs) => {
    const beats = sources.beats();
    const since = sources.syncSinceMs();
    if (beats === undefined || since === undefined) {
      return [];
    }
    return qrsPeaksBetween(beats, Math.max(fromMs, since), toMs, sources.pacing()).map((atMs) => ({
      atMs,
      glyph: SYNC_MARKER_GLYPH,
      colour: sources.colour,
    }));
  };
}

/** A sampler that writes the rest line: the marker layer has no trace of its own. */
const NO_TRACE_SAMPLE: SweepConfig["sample"] = (_startMs, count) =>
  Array.from({ length: count }, () => 0);

/**
 * The sweep configuration of the marker layer over an ECG trace band: the same rectangle, speed and
 * origin as the trace, no visible line (a transparent one) and a rest line 10 px from the top, which
 * is where the sweep puts the tip of a triangle (G1-SYN-003). The sweep erases the markers with the
 * trace.
 *
 * @param trace - The sweep configuration of the ECG trace.
 * @param markers - The marker source.
 * @returns The configuration of the layer.
 */
export function markerSweepOf(trace: SweepConfig, markers: SweepMarkerSource): SweepConfig {
  return {
    ...trace,
    sample: NO_TRACE_SAMPLE,
    mapping: {
      gainPxPerUnit: 1,
      baselineY: SYNC_MARKER_HEIGHT_PX,
      minY: 0,
      maxY: trace.rect.height,
    },
    colour: "transparent",
    disconnected: false,
    markers,
  };
}

/**
 * The marker source of the ECG row while SYNC is on and `undefined` while it is off (G1-SYN-003): the
 * row gives it to its trace, which then draws the marker layer. The source reads the latest snapshot
 * when a frame asks, so a new rhythm applies from the sweep position on.
 *
 * @param context - The context of the machine (a reactive read, called when the screen updates).
 * @returns The source, or `undefined` while SYNC is off.
 */
export function createSyncMarkers(
  context: () => MachineContext,
): Accessor<SweepMarkerSource | undefined> {
  const pacingState = createMemo(() => context().pacing);
  const pacing = createMemo(() => pacingOverlayOf(pacingState()));
  const source = syncMarkerSourceOf({
    beats: createBeatsReader(() => context().snapshot),
    pacing,
    syncSinceMs: () => context().defibrillation.syncSinceMs,
    colour: SCREEN_THEME.sync,
  });
  return createMemo(() => (context().defibrillation.sync ? source : undefined));
}
