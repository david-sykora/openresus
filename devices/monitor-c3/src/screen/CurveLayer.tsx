import { For, createMemo } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";

import { sweepConfigOf } from "./curve-sweep.js";
import styles from "./CurveLayer.module.css";
import { fieldRect } from "./geometry.js";

import type { PacingSource, PatientSource, ShockSource } from "./curve-samplers.js";
import type { CurveView } from "./curve-view.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link CurveLayer}. */
export interface CurveLayerProps {
  readonly views: readonly CurveView[];
  readonly palette: PaletteName;
  /** Where the samplers read the patient from when a frame asks. */
  readonly patient: PatientSource;
  /** Where the samplers read the pacing overlay of the pacer from when a frame asks (C3-PAC-038). */
  readonly pacing?: PacingSource;
  /** Where the ECG samplers read the times of the shocks the device delivered from when a frame asks (C3-ECG-036). */
  readonly shocks?: ShockSource;
  /** The injected session clock; the frames draw for its time (C3-SCR-098). */
  readonly clock: Clock;
  /** Triggers the frames; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
  /** The canvases keep drawing but are not shown, as while the diagnostic ECG covers the curve fields (C3-L12-008). */
  readonly hidden?: boolean;
}

/**
 * The canvases of the curve fields, one per field, sized to its trace area and placed between the
 * fills and the labels (C3-SCR-097): a pure rendering of the palette, the setup and the injected
 * clock.
 */
export const CurveLayer: Component<CurveLayerProps> = (props) => (
  <div
    class={styles["layer"]}
    classList={{ [styles["hidden"] ?? ""]: props.hidden === true }}
    data-testid="curve-layer"
    data-hidden={props.hidden === true}
  >
    <For each={props.views}>
      {(view) => {
        const config = createMemo(() =>
          sweepConfigOf(
            view,
            fieldRect(view.field),
            props.palette,
            props.patient,
            props.pacing,
            props.shocks,
          ),
        );
        return (
          <SweepCanvas
            config={config()}
            clock={props.clock}
            {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          />
        );
      }}
    </For>
  </div>
);
