import type { MonitorD3Mode } from "@openresus/protocol";

import type { ThresholdsInForce } from "../monitoring/arrhythmia-settings.js";
import type { LeadOffMessage } from "../monitoring/ecg-leads.js";
import type { NibpConditionKey } from "../nibp/nibp-model.js";
import type { PacerAlarmFact } from "../pacer/pacer-alarm-facts.js";
import type { CategoryName } from "./alarm-settings.js";

/** The generator and the rate of the snapshot rhythm: all the derived alarms read (D3-ALM-058). */
export interface RhythmFacts {
  readonly generatorId: string;
  readonly rateBpm: number | null;
}

/** The three values of the NIBP result that 04 displays (D3-ALM-031). */
export interface NibpValues {
  readonly systolic: number;
  readonly mean: number;
  readonly diastolic: number;
}

/** Which parameter blocks the layout of the current mode shows (D3-ALM-215). */
export interface DisplayedBlocks {
  readonly spo2: boolean;
  readonly pr: boolean;
  readonly co2: boolean;
  readonly nibp: boolean;
}

/**
 * Everything the alarms read, gathered from the machine by `machine/alarm-facts.ts` (D3-ALM-003:
 * the snapshot through 04, the instructor conditions and the setup). Values are the "displayed"
 * values of 05: `undefined` is no value.
 */
export interface AlarmFacts {
  /** The mode actually run: Monitor mode while the therapy access asks (D3-ALM-215). */
  readonly mode: MonitorD3Mode;
  /** The patient category in force: it selects the limits (D3-ALM-210). */
  readonly category: CategoryName;
  readonly blocks: DisplayedBlocks;
  /** The ECG1 source is `Pads` (D3-ALM-051, D3-ALM-057). */
  readonly padsSource: boolean;
  /** The ECG1 source delivers a signal (D3-ALM-050). */
  readonly ecgValid: boolean;
  readonly hr: number | undefined;
  /** The pacer delivers captured paced complexes (`flags.pacingCaptured`): no `Asystole` (OQ-2483). */
  readonly pacingCaptured: boolean;
  readonly rhythm: RhythmFacts | undefined;
  readonly thresholds: ThresholdsInForce;
  /** The lead-off condition and its text key (D3-ALM-070); `undefined` without one. */
  readonly leadOff: LeadOffMessage | undefined;
  readonly padsOff: boolean;
  readonly ecgNoise: boolean;
  readonly spo2: number | undefined;
  readonly pr: number | undefined;
  readonly sensorOff: boolean;
  readonly noPulse: boolean;
  /** `NIBP Simul` is on and a measurement runs: the SpO2 alarms keep their state (D3-ALM-216). */
  readonly spo2Held: boolean;
  readonly etco2: number | undefined;
  readonly awrr: number | undefined;
  readonly fico2: number | undefined;
  readonly apnea: boolean;
  /** The result 04 displays; `undefined` while it shows dashes (D3-ALM-031, D3-ALM-032). */
  readonly nibp: NibpValues | undefined;
  readonly nibpCondition: NibpConditionKey | undefined;
  readonly lowBattery: boolean;
  readonly noBattery: boolean;
  readonly depleted: boolean;
  /** The facts of the pacer alarms; empty outside Pacer mode. */
  readonly pacer: readonly PacerAlarmFact[];
}
