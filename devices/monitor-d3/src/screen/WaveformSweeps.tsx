import { Index, Match, Show, Switch, createMemo, untrack } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler, SweepSampler } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { entryOf } from "../lookup.js";
import { createEcgSampler } from "./ecg-sampler.js";
import { EcgSweepCanvas } from "./EcgSweepCanvas.js";
import { FillSweepCanvas } from "./FillSweepCanvas.js";
import { createRowSampler } from "./signal-sampler.js";
import { sweepConfigOf } from "./sweep.js";

import type { EcgSamplerSource, EcgTraceSource } from "./ecg-sampler.js";
import type { PaletteColours } from "./palette.js";
import type { SignalSource } from "./signal-sampler.js";
import type { RowView } from "./wave-rows.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link WaveformSweeps}. */
export interface WaveformSweepsProps {
  readonly rows: readonly RowView[];
  readonly colours: PaletteColours;
  /** The injected session clock; the frames draw for its time (D3-SCR-005). */
  readonly clock: Clock;
  /** Triggers the frames; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
  /** The patient and the history of each ECG row (D3-ECG-027); without it the ECG rows have no signal. */
  readonly ecg?: EcgTraceSource;
  /** The patient and the history of the pleth and capnogram rows (D3-SPO-004, D3-CO2-002); without it these rows write the flat line. */
  readonly signals?: SignalSource;
}

/** The trace colour of a kind of row (D3-SCR-030, D3-SCR-086). */
function colourOf(row: RowView, colours: PaletteColours): string {
  const byKind = {
    ecg1: colours.ecg,
    ecg2: colours.ecg,
    pleth: colours.spo2,
    co2: colours.co2,
    empty: colours.ecg,
  };
  return entryOf(byKind, row.kind);
}

/** Whether two sweeps are the same: the box, the kind, the speed, the origin, the gain, the colour and the fill. */
function sameSweep(left: string, right: string): boolean {
  return left === right;
}

/** Props of {@link RowSweep}. */
interface RowSweepProps {
  readonly row: Accessor<RowView>;
  readonly colours: PaletteColours;
  readonly clock: Clock;
  readonly scheduler?: FrameScheduler;
  readonly ecg?: EcgTraceSource;
  readonly signals?: SignalSource;
}

/** The history of an ECG row: none without a source, so the row writes the dashed line (D3-SCR-036). */
const NO_TRACE: EcgTraceSource["trace"] = () => [];

/** The sampler entry of a configuration: present only when the row has a sampler. */
interface SamplerEntry {
  readonly sample?: SweepSampler;
}

/** The sampler entry of a configuration: present only when the row has a sampler. */
function signalSamplerEntry(sample: SweepSampler | undefined): SamplerEntry {
  return sample === undefined ? {} : { sample };
}

/** The scheduler entry of the props of a canvas: present only when the screen was given one. */
interface SchedulerEntry {
  readonly scheduler?: FrameScheduler;
}

/** The scheduler entry of a canvas. */
function schedulerEntry(scheduler: FrameScheduler | undefined): SchedulerEntry {
  return scheduler === undefined ? {} : { scheduler };
}

/** One canvas of a row. */
const RowSweep: Component<RowSweepProps> = (props) => {
  const key = createMemo(
    () =>
      JSON.stringify([
        props.row().box,
        props.row().kind,
        props.row().speedMmPerS,
        props.row().originMs,
        props.row().pxPerMv,
        props.row().co2?.topMmHg,
        colourOf(props.row(), props.colours),
        props.row().fill,
      ]),
    undefined,
    { equals: sameSweep },
  );
  /** Where the sampler and the dashed line of an ECG row read the patient and the history of the row at every frame. */
  const ecgSource = (row: RowView): EcgSamplerSource => ({
    patient: () => props.ecg?.patient(),
    trace: () => (props.ecg?.trace ?? NO_TRACE)(row.kind === "ecg2" ? "ecg2" : "ecg1"),
    ...(props.ecg?.pacing === undefined ? {} : { pacing: props.ecg.pacing }),
    ...(props.ecg?.shocks === undefined ? {} : { shocks: props.ecg.shocks }),
  });
  /** Made again only when `key` changes: what else it reads is the same picture, so it is read without tracking. */
  const config = createMemo(() => {
    key();
    return untrack(() => {
      const row = props.row();
      return sweepConfigOf({
        box: row.box,
        kind: row.kind === "empty" ? "ecg1" : row.kind,
        speedMmPerS: row.speedMmPerS,
        originMs: row.originMs,
        colour: colourOf(row, props.colours),
        ...(row.pxPerMv === undefined
          ? signalSamplerEntry(
              props.signals === undefined ? undefined : createRowSampler(row, props.signals),
            )
          : { pxPerMv: row.pxPerMv, sample: createEcgSampler(ecgSource(row)) }),
      });
    });
  });
  const scheduler = (): SchedulerEntry => schedulerEntry(props.scheduler);
  return (
    <Switch fallback={<SweepCanvas config={config()} clock={props.clock} {...scheduler()} />}>
      <Match when={props.row().kind === "ecg1" || props.row().kind === "ecg2"}>
        <EcgSweepCanvas
          config={config()}
          trace={() => ecgSource(props.row()).trace()}
          clock={props.clock}
          {...scheduler()}
        />
      </Match>
      <Match when={props.row().fill}>
        <FillSweepCanvas config={config()} clock={props.clock} {...scheduler()} />
      </Match>
    </Switch>
  );
};

/**
 * The sweeps of the waveform rows (D3-SCR-004, D3-SCR-012, D3-SCR-117, D3-SCR-118): one canvas per
 * row that shows a waveform, x 12..524 and exactly the row's height. A change of the box, the kind,
 * the speed, the origin or the colour makes a new configuration, which clears the trace and draws
 * at the new size; the write position keeps running because it is a function of the clock and the
 * origin only (D3-SCR-020).
 */
export const WaveformSweeps: Component<WaveformSweepsProps> = (props) => (
  <Index each={props.rows}>
    {(row) => (
      <Show when={row().kind !== "empty"}>
        <RowSweep
          row={row}
          colours={props.colours}
          clock={props.clock}
          {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          {...(props.ecg === undefined ? {} : { ecg: props.ecg })}
          {...(props.signals === undefined ? {} : { signals: props.signals })}
        />
      </Show>
    )}
  </Index>
);
