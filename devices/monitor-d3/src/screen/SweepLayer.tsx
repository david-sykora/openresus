import { Show } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { ecgChannelOf } from "../machine/ecg-selectors.js";
import { syncOf } from "../machine/therapy-selectors.js";
import { PaceMarkers } from "./PaceMarkers.js";
import { RwaveMarkers } from "./RwaveMarkers.js";
import styles from "./Screen.module.css";
import { WaveformSweeps } from "./WaveformSweeps.js";

import type { MachineSnapshot } from "../machine/selectors.js";
import type { EcgTraceSource } from "./ecg-sampler.js";
import type { PaletteColours } from "./palette.js";
import type { SignalSource } from "./signal-sampler.js";
import type { RowView } from "./wave-rows.js";
import type { Accessor, Component } from "solid-js";

/** What the sweep layer reads of the views of the main screen. */
export interface SweepViews {
  readonly mode: Accessor<string>;
  readonly rows: Accessor<readonly RowView[]>;
}

/** Props of {@link SweepLayer}. */
export interface SweepLayerProps {
  readonly views: SweepViews;
  readonly colours: PaletteColours;
  readonly clock: Clock;
  /** The height of the layer in px: the whole screen, or the main area above a panel or dialog (D3-SCR-019). */
  readonly height: number;
  readonly ecg: EcgTraceSource;
  readonly signals: SignalSource;
  /** The state of the machine: the peaks of the R waves of `wave1` come from its sync state (D3-SYN-008). */
  readonly snapshot: Accessor<MachineSnapshot>;
  readonly scheduler?: FrameScheduler;
}

/**
 * The canvases over the screen (D3-SCR-004): one sweep for each row that shows a waveform and, in
 * Manual Defib mode, the layer of the R-wave markers of `wave1` (D3-SYN-008) and in Pacer mode the
 * layers of the pace markers of every ECG row and of the R-wave markers of `wave1` (D3-PAC-038,
 * D3-PAC-040). It is as high as the
 * main area; a panel or dialog covers the rest (D3-SCR-019).
 */
export const SweepLayer: Component<SweepLayerProps> = (props) => (
  <div
    class={styles["sweeps"]}
    style={{ height: `${String(props.height)}px` }}
    data-testid="sweeps"
  >
    <WaveformSweeps
      rows={props.views.rows()}
      colours={props.colours}
      clock={props.clock}
      ecg={props.ecg}
      signals={props.signals}
      {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
    />
    <Show when={props.views.mode() === "manual"}>
      <RwaveMarkers
        rows={props.views.rows()}
        peaks={() => syncOf(props.snapshot().context)?.rwavePeaks ?? []}
        colour={props.colours.marker}
        clock={props.clock}
        {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
      />
    </Show>
    <Show when={props.views.mode() === "pacer"}>
      <PaceMarkers
        rows={props.views.rows()}
        pulses={() => props.snapshot().context.pacer?.pulses ?? []}
        trace={(row) => ecgChannelOf(props.snapshot())[row === "ecg1" ? "trace1" : "trace2"]}
        colour={props.colours.marker}
        clock={props.clock}
        {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
      />
      <RwaveMarkers
        rows={props.views.rows()}
        peaks={() => props.snapshot().context.pacer?.rwavePeaks ?? []}
        colour={props.colours.marker}
        clock={props.clock}
        {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
      />
    </Show>
  </div>
);
