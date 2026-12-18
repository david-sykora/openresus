import type { SweepMarker, SweepMarkerSource } from "@openresus/device-sdk/sweep";

import { PACE_MARKER, SENSE_BAR } from "./channel-geometry.js";

/**
 * The markers of the pacer on channel 1 (L15-PAC-013, L15-PAC-029): a pace marker at each delivered
 * pulse and a sense bar at the R peak of each sensed QRS. The sources are built from the recorded
 * times of the machine, never from the current state, so a full redraw of the sweep puts the same
 * markers back.
 */

/** The recorded times a pacer marker source reads, as functions so that a source sees the latest. */
export interface PacerMarkerTimes {
  /** Session times of the delivered pulses. */
  readonly paceMs: () => readonly number[];
  /** Session times of the R peaks of the sensed QRS complexes. */
  readonly senseMs: () => readonly number[];
}

function inRange(times: readonly number[], fromMs: number, toMs: number): readonly number[] {
  return times.filter((atMs) => atMs >= fromMs && atMs < toMs);
}

/**
 * The pace markers and the sense bars of the pacer.
 *
 * @param times - The recorded times, read for every request.
 * @param colour - The colour of both markers.
 * @returns The marker source of the sweep.
 */
export function createPacerMarkerSource(
  times: PacerMarkerTimes,
  colour: string,
): SweepMarkerSource {
  return (fromMs, toMs): readonly SweepMarker[] => [
    ...inRange(times.paceMs(), fromMs, toMs).map((atMs): SweepMarker => ({
      atMs,
      colour,
      glyph: { kind: "verticalLine", heightPx: PACE_MARKER.heightPx, centredOnTrace: false },
    })),
    ...inRange(times.senseMs(), fromMs, toMs).map((atMs): SweepMarker => ({
      atMs,
      colour,
      glyph: { kind: "bar", widthPx: SENSE_BAR.widthPx, heightPx: SENSE_BAR.heightPx },
    })),
  ];
}

/**
 * Joins marker sources into one: the markers of all of them, in the range asked for.
 *
 * @param sources - The sources to join.
 * @returns The joined source.
 */
export function joinMarkerSources(sources: readonly SweepMarkerSource[]): SweepMarkerSource {
  return (fromMs, toMs): readonly SweepMarker[] =>
    sources.flatMap((source) => source(fromMs, toMs));
}
