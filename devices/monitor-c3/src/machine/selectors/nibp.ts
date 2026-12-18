import { cuffPressureAt } from "../../nibp/cuff.js";

import type {
  NibpPatientMode,
  NibpResult,
  NibpIntervalMin,
  NibpUiView,
} from "../../nibp/nibp-model.js";
import type { MachineSnapshot } from "../snapshot.js";

/** The interval mode as the screen shows it (C3-NBP-014, C3-NBP-016). */
export interface NibpIntervalDisplay {
  readonly minutes: NibpIntervalMin;
  /** The seconds to the next automatic measurement; `undefined` shows `--:--`. */
  readonly countdownSec: number | undefined;
}

/** What the screen draws of the NIBP: the user interface and the NIBP field (04, C3-NBP-002, C3-NBP-018). */
export interface NibpDisplay {
  readonly ui: NibpUiView;
  readonly patientMode: NibpPatientMode;
  readonly initialPressureMmHg: number;
  /** The initial pressure is in edit: it is drawn boxed (C3-NBP-006). */
  readonly editing: boolean;
  /** The result the field and the large view show; `undefined` shows the dashes. */
  readonly shown: NibpResult | undefined;
  /** The clock time of the last result of the mission, for `Last:`; `undefined` shows `--:--`. */
  readonly lastEpochMs: number | undefined;
  /** The last five results, newest first (C3-NBP-003). */
  readonly results: readonly NibpResult[];
  /** The interval mode; `undefined` while `Auto` is not selected. */
  readonly interval: NibpIntervalDisplay | undefined;
  /** The alarm slot of the field shows the clock symbol now (C3-NBP-016). */
  readonly clockShown: boolean;
  /** The framed R-wave indicator shows (C3-NBP-024, OQ-633). */
  readonly rWave: boolean;
}

/**
 * What the screen draws of the NIBP: the user interface in its view, the patient mode, the initial
 * pressure, the result and the countdown, the symbol of the alarm slot and the R-wave indicator
 * (shown while the setup field is on and the lead of the upper curve field is valid).
 *
 * @param snapshot - The state of the machine.
 * @returns The display.
 */
export function nibpDisplayOf(snapshot: MachineSnapshot): NibpDisplay {
  const { nibp, setup, monitoring } = snapshot.context;
  return {
    ui: nibp.ui,
    patientMode: nibp.patientMode,
    initialPressureMmHg: nibp.initialPressureMmHg,
    editing: nibp.meas === "initialEdit",
    shown: nibp.shown,
    lastEpochMs: nibp.results.at(0)?.wallEpochMs,
    results: nibp.results,
    interval:
      nibp.interval === "off"
        ? undefined
        : { minutes: nibp.intervalMin, countdownSec: nibp.countdownSec },
    clockShown: nibp.clockShown,
    rWave: setup.nibp.rWaveGating && monitoring.ecg.upperValid,
  };
}

/**
 * The pressure of the cuff bar now, in mmHg (C3-NBP-008): a function of the run of the
 * measurement and the clock, so the screen reads it again with every tick.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The clock time.
 * @returns The pressure, 0 when no measurement runs.
 */
export function cuffPressureOf(snapshot: MachineSnapshot, nowMs: number): number {
  return cuffPressureAt(snapshot.context.nibp.cuff, nowMs);
}
