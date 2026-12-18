import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { scaleIndexOfMax } from "./co2.js";

import type { Co2Speed, Co2Unit, ScaleIndex } from "./co2.js";
import type { CurveSpeed, GainChoice, GainFactor } from "./ecg-display.js";
import type { LeadChoice } from "./ecg-leads.js";
import type { AutoSource, AutoState } from "./ecg-source.js";
import type { LeadOffText } from "./lead-off-texts.js";
import type { OximeterSample, OximeterValues } from "./spo2.js";

/** The ECG curve fields: curve field 1 is the upper one, with the extras (C3-SCR-029). */
export type EcgCurveField = "curve1" | "curve2";

/** The display settings of the channels: the setup profile at every switch-on, changed by the context menus until switch-off (C3-ECG-035, C3-SCR-079). */
export interface DisplaySettings {
  /** One gain for all ECG curves (C3-ECG-010). */
  readonly ecgGain: GainChoice;
  /** One sweep speed for all ECG curves (C3-ECG-012). */
  readonly ecgSpeed: CurveSpeed;
  /** The 20 Hz filter acts on all ECG curves (C3-ECG-016). */
  readonly filter20Hz: boolean;
  readonly plethSpeed: CurveSpeed;
  readonly co2Unit: Co2Unit;
  readonly co2Scale: ScaleIndex;
  readonly co2Speed: Co2Speed;
}

/** What the heart symbol of curve field 1 shows (C3-ECG-007, C3-SPO-010). */
export type HeartSymbol = "off" | "ecg" | "spo2";

/** The no-signal tracking of one ECG curve (C3-ECG-013, EC07, EC08). */
export interface SignalTracker {
  /** Since when the lead of the curve is not valid; `undefined` while it is. */
  readonly lostSince: number | undefined;
  /** The curve shows the no-signal line: its lead was not valid for 1 s. */
  readonly off: boolean;
}

/** Whether an ECG curve showed the pads lead and from when the pacer pulses get a spike in it (C3-PAC-048). */
export interface SpikeTracker {
  /** The curve showed the pads lead `DE` or `DEauto` at the last look. */
  readonly pads: boolean;
  /** Pulses delivered before this time were delivered while the curve showed the pads lead and get no spike. */
  readonly from: number;
}

/** The state of the HR field (13-statechart, region `ecg`, part `hr`): no value, first value pending, value shown. */
export type HrState = "none" | "pending" | "value";

/** The state of the oximeter (13-statechart, region `spo2`). */
export type Spo2Phase =
  "noSensor" | "calibrating" | "measuring" | "lowPerfusion" | "noPulse" | "loose";

/** The state of the CO2 sensor (13-statechart, region `co2`). */
export type Co2Phase = "noSensor" | "starting" | "measuring" | "loose";

/** The ECG channel (13-statechart, region `ecg`). */
export interface EcgChannel {
  /** The state of the auto lead `Auto II/DE` (EC01 to EC06). */
  readonly auto: AutoState;
  readonly hrState: HrState;
  /** The source the label of the auto lead names; it keeps the last source after a loss (OQ-595). */
  readonly label: AutoSource;
  /** The lead each ECG curve field is set to in monitoring mode (C3-ECG-005, C3-SCR-079). */
  readonly leads: Readonly<Record<EcgCurveField, LeadChoice>>;
  /** Time at which the trace of each curve starts at the left edge of the trace area (C3-ECG-015). */
  readonly traceFrom: Readonly<Record<EcgCurveField, number>>;
  /** The gain `Auto` has picked, re-evaluated at each lead and rhythm change (C3-ECG-010, OQ-599). */
  readonly autoGain: GainFactor;
  /** The rhythm for which `autoGain` was evaluated. */
  readonly autoGainRhythm: string;
  /** The 4-pole cable delivered a valid limb lead in this mission (C3-ECG-019, OQ-596). */
  readonly limbSeen: boolean;
  /** The 6-pole cable delivered a valid chest lead in this mission (C3-ECG-019). */
  readonly chestSeen: boolean;
  /** The lead of the upper curve field is valid: it drives the HR (C3-ECG-017). */
  readonly upperValid: boolean;
  /** The QRS times the HR is made from, 9 at most (C3-ECG-017). */
  readonly beats: readonly number[];
  /** The HR in beats per minute; `undefined` shows the no-value bars. */
  readonly hr: number | undefined;
  readonly heart: HeartSymbol;
  /** The times of the QRS markers still on the sweep (C3-ECG-008). */
  readonly marks: readonly number[];
  readonly signal: Readonly<Record<EcgCurveField, SignalTracker>>;
  /** Since when each curve shows a lead of the ECG cable, for the spikes of the pacer (C3-PAC-048). */
  readonly spikes: Readonly<Record<EcgCurveField, SpikeTracker>>;
  /** The lead-off texts on the status/alarm line (C3-ECG-019). */
  readonly texts: readonly LeadOffText[];
  /** The texts the cables call for that are not shown yet; each appears 1 s after it was first missing. */
  readonly textsPending: readonly PendingLeadOffText[];
}

/** A lead-off text that waits for its 1 s (C3-ECG-019, OQ-679). */
export interface PendingLeadOffText extends LeadOffText {
  /** The time the condition of the text started. */
  readonly since: number;
}

/** The SpO2 channel (13-statechart, region `spo2`). */
export interface Spo2Channel {
  readonly phase: Spo2Phase;
  /** The oximeter delivered a valid reading in this mission (C3-SPO-009). */
  readonly seen: boolean;
  /** The server values of the averaging time (C3-SPO-006). */
  readonly window: readonly OximeterSample[];
  readonly values: OximeterValues;
  /** How far the pulse-signal bar is filled, 0 to 1 (C3-SPO-001). */
  readonly bar: number;
}

/** The CO2 channel (13-statechart, region `co2`). */
export interface Co2Channel {
  readonly phase: Co2Phase;
  /** The sensor was ready in this mission (C3-CO2-009, OQ-611). */
  readonly seen: boolean;
  /** The value of the field in mmHg; `undefined` shows the no-value bars. */
  readonly value: number | undefined;
}

/** Everything the three monitoring channels remember. */
export interface MonitoringState {
  readonly display: DisplaySettings;
  readonly ecg: EcgChannel;
  readonly spo2: Spo2Channel;
  readonly co2: Co2Channel;
}

/** At a switch-on no ECG has been seen: the curves show the no-signal line (C3-ECG-013, OQ-596). */
const NO_SIGNAL: SignalTracker = { lostSince: undefined, off: true };

/** At a switch-on every pulse that is delivered counts (C3-PAC-048). */
const NO_SPIKES: SpikeTracker = { pads: false, from: 0 };

/**
 * The display settings of a setup profile: the leads of the fixed view are set elsewhere; the gain,
 * speeds, filter, unit and scale come from the profile at every switch-on (C3-ECG-035).
 *
 * @param setup - The setup profile in force.
 * @returns The settings.
 */
export function displayOf(setup: MonitorC3SetupProfile): DisplaySettings {
  return {
    ecgGain: setup.ecg.amplitude,
    ecgSpeed: setup.ecg.speedMmPerS,
    filter20Hz: setup.ecg.filter20Hz,
    plethSpeed: setup.oximetry.speedMmPerS,
    co2Unit: setup.co2.unit,
    co2Scale: scaleIndexOfMax(setup.co2.scaleMaxMmHg),
    co2Speed: setup.co2.speedMmPerS,
  };
}

/**
 * The channels at a switch-on: nothing seen, no value, `DEauto` and `III` (C3-ECG-005, C3-ECG-003).
 *
 * @param setup - The setup profile in force.
 * @returns The fresh state.
 */
export function freshMonitoring(setup: MonitorC3SetupProfile): MonitoringState {
  return {
    display: displayOf(setup),
    ecg: {
      auto: "none",
      hrState: "none",
      label: "de",
      leads: { curve1: "auto", curve2: "III" },
      traceFrom: { curve1: 0, curve2: 0 },
      autoGain: 1,
      autoGainRhythm: "",
      limbSeen: false,
      chestSeen: false,
      upperValid: false,
      beats: [],
      hr: undefined,
      heart: "off",
      marks: [],
      signal: { curve1: NO_SIGNAL, curve2: NO_SIGNAL },
      spikes: { curve1: NO_SPIKES, curve2: NO_SPIKES },
      texts: [],
      textsPending: [],
    },
    spo2: {
      phase: "noSensor",
      seen: false,
      window: [],
      values: { spo2: undefined, pr: undefined },
      bar: 0,
    },
    co2: { phase: "noSensor", seen: false, value: undefined },
  };
}
