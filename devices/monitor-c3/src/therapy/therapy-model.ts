import type { MonitorC3Mode } from "@openresus/protocol";

import type { AedState } from "./aed-model.js";
import type { ChargeRun } from "./charge-time.js";
import type { ManualEnergyJ } from "./energy-list.js";

/**
 * The states of manual mode (13-statechart, `therapy.manual`): the switch to the panel, idle, the
 * charge, ready, the Async shock hold and the abort after a Shock press with the impedance not
 * `OK`, and the sync hold: the Shock key held in Sync or Auto Sync mode until a QRS (08-sync,
 * `manual.syncHold`).
 */
export type ManualPhase =
  "entering" | "idle" | "charging" | "ready" | "shockHold" | "syncHold" | "aborting";

/** The temporary instruction texts of manual mode (C3-MAN-062): `Shock performed - Perform CPR` and `Shock aborted`. */
export type TherapyNote = "shockPerformed" | "shockAborted";

/** The CPR timer of the mission: stopped at `00:00` before its first start (C3-MAN-046, OQ-697). */
export interface CprTimer {
  readonly running: boolean;
  readonly seconds: number;
}

/** Everything the region `therapy` remembers for a mission (13-statechart, region `therapy`). */
export interface TherapyState {
  /** The mode of the latest `mode.enter*` event: a direct switch between AED and manual mode keeps the mode clock (C3-MAN-049). */
  readonly lastMode: MonitorC3Mode;
  /** A mode was entered since the switch-on: the first entry, by the start mode, is drawn at once (C3-AED-004). */
  readonly modeEntered: boolean;
  /** The state of manual mode; `undefined` in the other modes. */
  readonly phase: ManualPhase | undefined;
  /** The state of AED mode; `undefined` in the other modes (06-aed, `therapy.aed`). */
  readonly aed: AedState | undefined;
  /** The AED energy of the mission: the setup value at the first AED entry, then kept; separate from the manual energy (C3-AED-064, C3-AED-067). */
  readonly aedEnergyJ: ManualEnergyJ | undefined;
  /** The mode whose screen stays while the manual panel switches in (C3-MAN-004). */
  readonly enteringFrom: MonitorC3Mode;
  /** The selected manual energy; unset until the first manual entry of the mission (C3-MAN-020). */
  readonly energyJ: ManualEnergyJ | undefined;
  /** The jog dial is assigned to the energy: box highlighted, `◉` before the text (C3-MAN-021). */
  readonly jogOnEnergy: boolean;
  /** The temporary text that replaces the idle text (C3-MAN-062). */
  readonly note: TherapyNote | undefined;
  /** `Assess heart rhythm` is shown (C3-MAN-048, C3-MAN-061). */
  readonly reminder: boolean;
  /** The running charge; present while charging. */
  readonly charge: ChargeRun | undefined;
  /** In the sync hold: the QRS has come and the 15 ms delay runs, so letting go of Shock no longer stops the shock (OQ-801). */
  readonly syncReleasing: boolean;
  /** The pads were on the patient with the cable plugged in at some time of the mission (C3-MAN-010, OQ-768). */
  readonly padsContact: boolean;
  /** The shocks delivered in the mission, AED and manual together (C3-MAN-045). */
  readonly shockCount: number;
  /** The clock times of the shocks delivered in the mission, oldest first; the curves draw their artefact (C3-ECG-036). */
  readonly shockTimesMs: readonly number[];
  readonly cpr: CprTimer;
  /** The mode clock in seconds; `undefined` while it does not run (C3-MAN-049). */
  readonly modeClockS: number | undefined;
}

/**
 * The therapy part of a switch-on: no mode, no energy, the counters at zero, the CPR timer
 * stopped at `00:00` and the mode clock stopped (C3-PWR-008, C3-MAN-045, C3-MAN-046, C3-MAN-049).
 *
 * @returns The fresh state.
 */
export function freshTherapy(): TherapyState {
  return {
    lastMode: "monitoring",
    modeEntered: false,
    phase: undefined,
    aed: undefined,
    aedEnergyJ: undefined,
    enteringFrom: "monitoring",
    energyJ: undefined,
    jogOnEnergy: false,
    note: undefined,
    reminder: false,
    charge: undefined,
    syncReleasing: false,
    padsContact: false,
    shockCount: 0,
    shockTimesMs: [],
    cpr: { running: false, seconds: 0 },
    modeClockS: undefined,
  };
}

/** Whether manual mode holds a charge in any of its stages: the bar shows it and Cancel discharges it (C3-MAN-037). */
export function isChargeHeld(phase: ManualPhase | undefined): boolean {
  return phase === "charging" || isReadyPhase(phase);
}

/** Whether the charge is complete: the bar is full and `Ready for shock` shows (C3-MAN-031). */
export function isReadyPhase(phase: ManualPhase | undefined): boolean {
  return phase === "ready" || phase === "shockHold" || phase === "syncHold" || phase === "aborting";
}
