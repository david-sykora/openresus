import type { EcgLeads, MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { electrodesOfSet } from "../ecg-lead-table.js";
import { co2Armed } from "../monitoring/co2-channel.js";
import { nibpStartedSinceOn } from "../nibp/nibp-signals.js";
import { nibpViewOf } from "../nibp/nibp-view.js";
import { NO_VALUE_TEXT, valueText } from "../screen/value-format.js";
import {
  OPEN_FORMAT,
  RATE_FORMAT,
  SPO2_FORMAT,
  TEMPERATURE_FORMAT,
} from "../screen/value-formats.js";
import { nibpTechnicalAlarmOf } from "./nibp-alarm.js";
import { rhythmClassOf } from "./rhythm-class.js";

import type { MonitoringState } from "../monitoring/monitoring-state.js";
import type { NibpState } from "../nibp/nibp-model.js";
import type { NibpShown } from "../nibp/nibp-view.js";
import type { ValueFormat } from "../screen/value-format.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { RhythmClass } from "./rhythm-class.js";

/** What the alarm system reads of the rest of the device: the channels of 04, the NIBP and the patient. */
export interface AlarmSource {
  readonly settings: MonitorB8SetupProfile;
  /** The `Apnea (CO2)` alarm is on; the setup profile has no field for it (OQ-1477). */
  readonly apneaAlarmOn: boolean;
  readonly monitoring: MonitoringState;
  readonly nibp: NibpState;
  readonly patient: PatientSnapshot | undefined;
}

/** The facts of one moment that the conditions and the arming read (05, "Server interface"). */
export interface AlarmFacts {
  /** The ECG is valid: the cable is on and no limb electrode of the set is off (B8-ALM-050, B8-ALM-070). */
  readonly ecgValid: boolean;
  /** The displayed values; `undefined` while a value is not displayed (`---`, off; B8-ALM-003). */
  readonly hr: number | undefined;
  readonly spo2: number | undefined;
  readonly pr: number | undefined;
  readonly etco2: number | undefined;
  readonly rr: number | undefined;
  readonly t1: number | undefined;
  /** The displayed NIBP result; `undefined` for dashes (B8-ALM-040, B8-ALM-204). */
  readonly nibp: NibpShown | undefined;
  /** The clock time of the displayed NIBP result, which identifies it (B8-ALM-124, OQ-1470); `undefined` for dashes. */
  readonly nibpResultAtMs: number | undefined;
  readonly spo2ProbeOn: boolean;
  /** SpO2 values were displayed since switch-on or standby (B8-ALM-071). */
  readonly spo2Seen: boolean;
  /** The probe is on and the patient has no pulse (B8-SPO-012). */
  readonly spo2NoPulse: boolean;
  readonly co2LineOn: boolean;
  /** CO2 was measured since switch-on or standby (B8-ALM-072). */
  readonly co2Seen: boolean;
  /** The apnea limit has run out without a breath (B8-CO2-012). */
  readonly co2Apnea: boolean;
  /** The CO2 alarms are armed (B8-ALM-054). */
  readonly co2Armed: boolean;
  /** A NIBP measurement was started since switch-on (B8-ALM-052). */
  readonly nibpStarted: boolean;
  /** The technical NIBP alarm that holds (B8-ALM-073). */
  readonly nibpTechnical: AlarmId | undefined;
  readonly rhythm: RhythmClass;
}

/** The limb electrodes: the cable and the reference electrode must be on for a valid ECG (B8-ALM-070, OQ-1243). */
const LIMB_ELECTRODES: readonly string[] = ["RA", "LA", "LL", "RL"];

/**
 * Whether the ECG is valid for the alarms (B8-ALM-050, B8-ALM-070, OQ-1243, OQ-1457): the cable is
 * on and no limb electrode of the connected set is off (`RA`, `LA`, `LL`, and `RL` of a 5-wire or
 * 12-lead set). A chest electrode alone does not matter.
 *
 * @param leads - The cable and the electrodes that are off.
 * @returns `true` while the ECG is valid.
 */
export function ecgValidForAlarms(leads: EcgLeads): boolean {
  return (
    leads.set !== "none" &&
    electrodesOfSet(leads.set).every(
      (electrode) => !LIMB_ELECTRODES.includes(electrode) || !leads.off.includes(electrode),
    )
  );
}

/** The value as the window shows it, or `undefined` for `---` (B8-ALM-003, OQ-1464). */
function displayed(value: number | undefined, format: ValueFormat): number | undefined {
  const text = valueText(value, format);
  return text === NO_VALUE_TEXT ? undefined : Number(text);
}

/**
 * The time of the displayed NIBP result, which identifies it for the alarms that a pause key press
 * ended (B8-ALM-124, OQ-1470).
 *
 * @param nibp - The NIBP state.
 * @param nowMs - The time of the clock.
 * @returns The clock time of the result, or `undefined` while dashes show.
 */
export function nibpResultTimeOf(nibp: NibpState, nowMs: number): number | undefined {
  const view = nibpViewOf(nibp, nowMs);
  return view.shown === undefined ? undefined : view.resultAtMs;
}

/**
 * The facts of a moment, read from the channels, the NIBP and the patient (B8-ALM-002): the values
 * as they are displayed, the cable, the probes, the line, the NIBP end and the rhythm class.
 *
 * @param source - The channels, the NIBP, the patient and the settings.
 * @param nowMs - The time of the clock.
 * @returns The facts.
 */
export function alarmFactsOf(source: AlarmSource, nowMs: number): AlarmFacts {
  const { monitoring, nibp, patient, settings } = source;
  const { spo2, co2, temperature } = monitoring;
  return {
    ecgValid: ecgValidForAlarms(patient?.attachments.ecgLeads ?? { set: "none", off: [] }),
    hr: displayed(monitoring.ecg.hr, RATE_FORMAT),
    spo2: displayed(spo2.values.spo2, SPO2_FORMAT),
    pr: displayed(spo2.values.pr, RATE_FORMAT),
    etco2: displayed(co2.values.etco2, OPEN_FORMAT),
    rr: displayed(co2.values.rr, OPEN_FORMAT),
    t1: settings.temperature.measurement
      ? displayed(temperature.value, TEMPERATURE_FORMAT)
      : undefined,
    nibp: nibpViewOf(nibp, nowMs).shown,
    nibpResultAtMs: nibpResultTimeOf(nibp, nowMs),
    spo2ProbeOn: spo2.probeOnAt !== undefined,
    spo2Seen: spo2.seen,
    spo2NoPulse: !spo2.signal.pulsePresent,
    co2LineOn: co2.lineOnAt !== undefined,
    co2Seen: co2.seen,
    co2Apnea: co2.apnea,
    co2Armed: co2Armed(co2, nowMs),
    nibpStarted: nibpStartedSinceOn(nibp),
    nibpTechnical: nibpTechnicalAlarmOf(nibp),
    rhythm: rhythmClassOf(patient),
  };
}
