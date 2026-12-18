import { Show, createMemo, untrack } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler, SweepConfig, SweepMarkerSource } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { sweepConfigOf } from "./sweep.js";

import type { RowView } from "./wave-rows.js";
import type { Accessor, Component } from "solid-js";

/** The width and height of an R-wave marker: a white bar of about 3 x 10 px (D3-SYN-008). */
export const RWAVE_MARKER_WIDTH_PX = 3;
export const RWAVE_MARKER_HEIGHT_PX = 10;

/** The marker stands at the top of the `wave1` row: its bar is centred this far below the top of the row, so it covers rows 0 to 9 of it. */
const MARKER_CENTRE_FROM_TOP = RWAVE_MARKER_HEIGHT_PX / 2;

/** A sampler that writes the baseline: the overlay has no trace of its own, only markers. */
const NO_TRACE_SAMPLE: SweepConfig["sample"] = (_startMs, count) =>
  new Array<number>(count).fill(0);

/**
 * The markers of a list of R-wave peaks (D3-SYN-008): a white bar at each peak time. The source is
 * built from the recorded peaks and never from the state of the moment, so the same range always
 * gives the same markers and a full redraw reproduces them.
 *
 * @param peaks - A function that reads the peaks in force, oldest first.
 * @param colour - The `marker` token of the palette in force.
 * @returns The marker source for the sweep.
 */
export function rwaveMarkerSourceOf(
  peaks: () => readonly number[],
  colour: string,
): SweepMarkerSource {
  return (fromMs, toMs) =>
    peaks()
      .filter((atMs) => atMs >= fromMs && atMs < toMs)
      .map((atMs) => ({
        atMs,
        glyph: { kind: "bar", widthPx: RWAVE_MARKER_WIDTH_PX, heightPx: RWAVE_MARKER_HEIGHT_PX },
        colour,
      }));
}

/**
 * The sweep configuration of the marker layer over a `wave1` row: the same box, speed and origin as
 * the row, no visible trace (a transparent line) and a rest line at the top of the row, which is
 * where the sweep centres a bar glyph (D3-SYN-008, D3-SCR-037).
 *
 * @param row - The `wave1` row.
 * @param markers - The marker source.
 * @returns The configuration.
 */
export function markerSweepOf(row: RowView, markers: SweepMarkerSource): SweepConfig {
  const config = sweepConfigOf({
    box: row.box,
    kind: "ecg1",
    speedMmPerS: row.speedMmPerS,
    originMs: row.originMs,
    colour: "transparent",
    markers,
    sample: NO_TRACE_SAMPLE,
  });
  return { ...config, mapping: { ...config.mapping, baselineY: MARKER_CENTRE_FROM_TOP } };
}

/** Props of {@link RwaveMarkers}. */
export interface RwaveMarkersProps {
  readonly rows: readonly RowView[];
  /** The peaks of the R waves, oldest first (D3-SYN-008); empty while sync is off. */
  readonly peaks: Accessor<readonly number[]>;
  /** The `marker` token of the palette in force. */
  readonly colour: string;
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
}

/**
 * The R-wave markers of `wave1` (D3-SYN-008, D3-SCR-037): a canvas over the row that draws a white
 * bar of 3 x 10 px at the top of the row at the sweep position of each peak. The sweep erases it
 * with the trace; markers already drawn when sync ends scroll out with the trace.
 */
export const RwaveMarkers: Component<RwaveMarkersProps> = (props) => {
  const row = createMemo(
    () => props.rows.find((candidate) => candidate.id === "wave1" && candidate.kind !== "empty"),
    undefined,
    { equals: (left, right) => JSON.stringify(left) === JSON.stringify(right) },
  );
  const key = createMemo(() =>
    JSON.stringify([row()?.box, row()?.speedMmPerS, row()?.originMs, props.colour]),
  );
  const config = createMemo(() => {
    key();
    return untrack(() => {
      const current = row();
      return current === undefined
        ? undefined
        : markerSweepOf(current, rwaveMarkerSourceOf(props.peaks, props.colour));
    });
  });
  return (
    <Show when={config()}>
      {(current) => (
        <SweepCanvas
          config={current()}
          clock={props.clock}
          {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
        />
      )}
    </Show>
  );
};
