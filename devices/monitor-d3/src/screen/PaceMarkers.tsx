import { For, Show, createMemo, untrack } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler, SweepConfig, SweepMarkerSource } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { leadAt } from "../monitoring/ecg-trace.js";
import { sweepConfigOf } from "./sweep.js";

import type { Trace } from "../monitoring/ecg-trace.js";
import type { PacerPulse } from "../pacer/pacer-model.js";
import type { RowView } from "./wave-rows.js";
import type { Accessor, Component } from "solid-js";

/** The width and height of a pace marker: a white bar of about 4 x 54 px, whatever the gain (D3-PAC-038, OQ-2331). */
export const PACE_MARKER_WIDTH_PX = 4;
export const PACE_MARKER_HEIGHT_PX = 54;

/** A sampler that writes the baseline: the overlay has no trace of its own, only markers. */
const NO_TRACE_SAMPLE: SweepConfig["sample"] = (_startMs, count) =>
  new Array<number>(count).fill(0);

/** The ECG kind of a row that can show a pace marker (D3-PAC-039): a `pleth` or CO2 row never does. */
type EcgRowKind = "ecg1" | "ecg2";

/** The ECG kind of a row, or `undefined` for a row that is not an ECG row. */
function ecgKindOf(row: RowView): EcgRowKind | undefined {
  return row.kind === "ecg1" || row.kind === "ecg2" ? row.kind : undefined;
}

/**
 * The markers of the pulses of a row (D3-PAC-038, D3-PAC-039): a white bar at each pulse time, in
 * every row that shows a lead of the ECG cable, whether or not the pulse captures. A pulse that fell
 * in a time at which the row had no valid signal (a lead-off trace) gets none. The source is built
 * from the recorded pulses and the history of the row, never from the state of the moment, so the
 * same range always gives the same markers and a full redraw reproduces them.
 *
 * @param pulses - A function that reads the pulses in force, oldest first.
 * @param trace - A function that reads the history of the row.
 * @param colour - The `marker` token of the palette in force.
 * @returns The marker source for the sweep.
 */
export function paceMarkerSourceOf(
  pulses: () => readonly PacerPulse[],
  trace: () => Trace,
  colour: string,
): SweepMarkerSource {
  return (fromMs, toMs) =>
    pulses()
      .filter((pulse) => pulse.atMs >= fromMs && pulse.atMs < toMs)
      .filter((pulse) => leadAt(trace(), pulse.atMs) !== undefined)
      .map((pulse) => ({
        atMs: pulse.atMs,
        glyph: { kind: "bar", widthPx: PACE_MARKER_WIDTH_PX, heightPx: PACE_MARKER_HEIGHT_PX },
        colour,
      }));
}

/**
 * The sweep configuration of the marker layer over an ECG row: the same box, speed and origin as
 * the row, no visible trace (a transparent line at zero) and the rest line of the row, which is
 * where the sweep centres a bar glyph: the bar stands on the baseline whatever the gain (D3-PAC-038).
 *
 * @param row - The ECG row.
 * @param markers - The marker source.
 * @returns The configuration.
 */
export function paceMarkerSweepOf(row: RowView, markers: SweepMarkerSource): SweepConfig {
  return sweepConfigOf({
    box: row.box,
    kind: ecgKindOf(row) ?? "ecg1",
    speedMmPerS: row.speedMmPerS,
    originMs: row.originMs,
    colour: "transparent",
    markers,
    sample: NO_TRACE_SAMPLE,
  });
}

/** Props of {@link PaceMarkers}. */
export interface PaceMarkersProps {
  readonly rows: readonly RowView[];
  /** The pulses of the pacer, oldest first; empty outside Pacer mode (D3-PAC-039). */
  readonly pulses: Accessor<readonly PacerPulse[]>;
  /** The history of an ECG row: a time without a valid signal draws no marker. */
  readonly trace: (row: EcgRowKind) => Trace;
  /** The `marker` token of the palette in force. */
  readonly colour: string;
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
}

/** Props of {@link RowPaceMarkers}. */
interface RowPaceMarkersProps extends Omit<PaceMarkersProps, "rows"> {
  readonly row: RowView;
  readonly kind: EcgRowKind;
}

/** The marker canvas of one ECG row. */
const RowPaceMarkers: Component<RowPaceMarkersProps> = (props) => {
  const key = createMemo(() =>
    JSON.stringify([
      props.row.box,
      props.row.kind,
      props.row.speedMmPerS,
      props.row.originMs,
      props.colour,
    ]),
  );
  const config = createMemo(() => {
    key();
    return untrack(() =>
      paceMarkerSweepOf(
        props.row,
        paceMarkerSourceOf(props.pulses, () => props.trace(props.kind), props.colour),
      ),
    );
  });
  return (
    <SweepCanvas
      config={config()}
      clock={props.clock}
      {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
    />
  );
};

/**
 * The pace markers (D3-PAC-038, D3-PAC-039, D3-SCR-037): a canvas over every waveform row that shows
 * a lead of the ECG cable, that draws a white bar of 4 x 54 px centred on the baseline of the row at
 * the sweep position of each pulse. The sweep erases it with the trace; markers already drawn when
 * pacing stops scroll out with the trace. A pleth row and a CO2 row get no canvas.
 */
export const PaceMarkers: Component<PaceMarkersProps> = (props) => (
  <For each={props.rows}>
    {(row) => (
      <Show when={ecgKindOf(row)}>
        {(kind) => (
          <RowPaceMarkers
            row={row}
            kind={kind()}
            pulses={props.pulses}
            trace={props.trace}
            colour={props.colour}
            clock={props.clock}
            {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          />
        )}
      </Show>
    )}
  </For>
);
