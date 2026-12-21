import { Show, createMemo, on, untrack } from "solid-js";

import { useFixedStage } from "@openresus/device-sdk/stage";
import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler, SweepMarkerSource } from "@openresus/device-sdk/sweep";

import { pacingOverlayOf, sourcesOf } from "../machine/index.js";
import { regionAttributes, regionOf } from "./regions.js";
import styles from "./Screen.module.css";
import { markerSweepOf } from "./sync-markers.js";
import { SCREEN_THEME } from "./theme.js";
import { sampleRateOf, traceConfigOf } from "./trace-config.js";
import { samplerOf } from "./trace-samplers.js";

import type { MachineContext, SourcesView } from "../machine/index.js";
import type { RegionName, StageLayout } from "./layout-model.js";
import type { TraceKind } from "./trace-config.js";
import type { Component } from "solid-js";

/** Props of {@link TraceSweep}. */
export interface TraceSweepProps {
  /** The layout of the stage in force: the band of the trace and `pxPerMm` (G1-STG-005). */
  readonly layout: StageLayout;
  readonly kind: TraceKind;
  /** The region of the trace band and the region of the row that holds it. */
  readonly band: RegionName;
  readonly row: RegionName;
  /** The context of the machine: the clock, the patient and the source in use. */
  readonly context: MachineContext;
  /** Frame trigger of the sweeps; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler | undefined;
  /**
   * The markers of the trace (the sync markers of the ECG, G1-SYN-003): a second layer over the band
   * with the same rectangle, speed and origin, drawn only while the source is available. Without a
   * source there is no layer.
   */
  readonly markers?: SweepMarkerSource | undefined;
}

/** The colour of a trace: the colour token of its row (G1-SCR-018). */
const TRACE_COLOURS: Readonly<Record<TraceKind, string>> = {
  ecg: SCREEN_THEME.ecg,
  pleth: SCREEN_THEME.spo2,
  capnogram: SCREEN_THEME.co2,
};

/** Whether the source of a trace is available. */
function availableIn(sources: SourcesView, kind: TraceKind): boolean {
  switch (kind) {
    case "ecg":
      return sources.ecg;
    case "pleth":
      return sources.pleth;
    case "capnogram":
      return sources.capnogram;
  }
}

/**
 * The band of one trace: an erase-bar sweep of the platform at the speed and the scale of the stage
 * in force, or a dashed baseline while the source is not available (G1-ECG-005, G1-ECG-006,
 * G1-SPO-001, G1-CO2-001). The sweep is a function of the session clock only: a change of the stage
 * starts a new sweep at the left edge of its new band, a change of the availability redraws the
 * band, and a change of the patient applies from the write position on (G1-ECG-009). The canvas is
 * mounted once the stage has a size: before the host reports one the scale is 0 and a sweep cannot
 * size its backing store. A trace with `markers` has a second canvas over it that draws them.
 */
export const TraceSweep: Component<TraceSweepProps> = (props) => {
  const stage = useFixedStage();
  const available = createMemo(() => availableIn(sourcesOf(props.context), props.kind));
  /** The overlay of the device's own pulses, made again only when the pacing state changes, not at every frame (TS-70). */
  const pacingState = createMemo(() => props.context.pacing);
  const pacing = createMemo(() => pacingOverlayOf(pacingState()));
  /** The shocks the device delivered, for the shock artefact of the ECG (G1-ECG-011). */
  const shocks = (): readonly number[] => props.context.defibrillation.shockTimesMs;
  /** The session time at which the sweep of the stage in force started; it moves with the orientation only. */
  const origin = createMemo(
    on(
      () => props.layout.orientation,
      () => untrack(() => props.context.clock.now()),
    ),
  );
  const config = createMemo(() =>
    traceConfigOf({
      kind: props.kind,
      band: regionOf(props.layout, props.band),
      pxPerMm: props.layout.pxPerMm,
      colour: TRACE_COLOURS[props.kind],
      originMs: origin(),
      disconnected: !available(),
      sample: samplerOf(
        props.kind,
        () => props.context.snapshot,
        sampleRateOf(props.kind, props.layout.pxPerMm),
        pacing,
        shocks,
      ),
    }),
  );
  const markerConfig = createMemo(() =>
    props.markers === undefined || !available()
      ? undefined
      : markerSweepOf(config(), props.markers),
  );
  return (
    <div
      class={styles["trace"]}
      aria-hidden="true"
      data-trace={available() ? "wave" : "dashed"}
      {...regionAttributes(props.layout, props.band, props.row)}
    >
      <Show when={stage.transform().scale > 0}>
        <SweepCanvas
          config={config()}
          clock={props.context.clock}
          {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
        />
        <Show when={markerConfig()}>
          {(layer) => (
            <SweepCanvas
              config={layer()}
              clock={props.context.clock}
              {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
            />
          )}
        </Show>
      </Show>
    </div>
  );
};
