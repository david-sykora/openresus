import { Index, Show, createMemo } from "solid-js";

import { SweepCanvas } from "@openresus/device-sdk/sweep";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Clock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";

import { createSampler } from "./samplers.js";
import { sweepConfigOf } from "./sweep.js";
import { SCREEN_THEME } from "./theme.js";

import type { FieldView } from "./waveform-fields.js";
import type { Component } from "solid-js";

/** Props of {@link WaveformSweeps}. */
export interface WaveformSweepsProps {
  readonly fields: readonly FieldView[];
  /** The clock time at which every sweep is at the left edge of the area (B8-SCR-033). */
  readonly originMs: number;
  /** The injected session clock; the frames draw for its time (B8-SCR-005). */
  readonly clock: Clock;
  /** The patient as it is now; the samplers read it when a frame asks. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Triggers the frames; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
}

/**
 * Whether two fields have the same sweep: the box, the speed, the baseline and the colour. What a
 * trace shows (the lead, the size, flat or not) is read by the sampler at draw time and does not
 * restart the sweep, so a lead chosen in the menu continues from the sweep position (B8-ECG-006).
 */
function sameSweep(left: FieldView, right: FieldView): boolean {
  return (
    left.id === right.id &&
    left.box.left === right.box.left &&
    left.box.top === right.box.top &&
    left.box.width === right.box.width &&
    left.box.height === right.box.height &&
    left.speedMmPerS === right.speedMmPerS &&
    left.baselineY === right.baselineY &&
    left.colour === right.colour
  );
}

/**
 * The sweeps of the four waveform fields: one canvas per field, sized exactly to it (B8-SCR-004),
 * between the labels and the touch layer. A change of the area, the speed or the origin gives a
 * canvas a new configuration, which clears the trace and restarts the sweep at the new left edge
 * (B8-SCR-033); a field without a row (ECG 2 on a 3-wire cable) has no canvas (B8-ECG-003).
 */
export const WaveformSweeps: Component<WaveformSweepsProps> = (props) => (
  <Index each={props.fields}>
    {(field) => {
      const sweep = createMemo(field, undefined, { equals: sameSweep });
      const sample = createSampler({ field, patient: props.patient });
      const config = createMemo(() =>
        sweepConfigOf(sweep(), SCREEN_THEME[sweep().colour], props.originMs, sample),
      );
      return (
        <Show when={!field().empty}>
          <SweepCanvas
            config={config()}
            clock={props.clock}
            {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          />
        </Show>
      );
    }}
  </Index>
);
