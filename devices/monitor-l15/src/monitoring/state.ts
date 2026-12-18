import { DEFAULT_SIZE_INDEX } from "./leads.js";

import type { Breath } from "./co2-measures.js";
import type { Ch1Source } from "./leads.js";

/**
 * The extended state of the ecg, spo2 and co2 regions (13-statechart): what
 * the regions remember between events. It is part of the machine context, so
 * the screen reads it from the machine snapshot only (L15-SCR-063).
 */

/** The ECG drawn from a time on: the source (lead) and the size (L15-ECG-002, L15-ECG-003). */
export interface TraceSegment {
  /** Session time in milliseconds from which this source and size apply. */
  readonly fromMs: number;
  readonly source: Ch1Source;
  /** Index into the list of sizes. */
  readonly sizeIndex: number;
}

/** The context of the ecg region. */
export interface EcgContext {
  /** Index into the list of sizes; `x1.0` at every power on (OQ-260). */
  readonly sizeIndex: number;
  /** QRS volume 0 to 10; 0 at every power on (L15-ECG-008). */
  readonly qrsVolume: number;
  /** What channel 1 drew from when; the sampler of the trace reads it. Oldest first. */
  readonly timeline: readonly TraceSegment[];
  /** The ECG source is lost: `ecg.sourceLost` was raised and `ecg.sourceSensed` has not followed yet (EC10, EC12, EC14). */
  readonly sourceLost: boolean;
  /** Labels of the electrodes named in the message `<X> Leads Off`. */
  readonly offLabels: readonly string[];
  /** QRS times of the averaging window in milliseconds, oldest first (L15-SCR-039). */
  readonly beats: readonly number[];
  /** Time of the first QRS since the ECG became valid; `undefined` before it. */
  readonly firstBeatAtMs: number | undefined;
  /** The HR is shown from here on: `timer.hrFirst` has run (OQ-177). */
  readonly hrReady: boolean;
  /** The averaged heart rate in beats per minute; `undefined` when there is none. */
  readonly hrBpm: number | undefined;
  /** Time of the last QRS in milliseconds; the heart symbol flashes after it. */
  readonly lastQrsAtMs: number | undefined;
}

/** `Normal` or `High` sensitivity of the SpO2 module (L15-SPO-006). */
export type Spo2Sensitivity = "normal" | "high";

/** Averaging time of the SpO2 module in seconds (L15-SPO-006). */
export type Spo2Averaging = 4 | 8 | 12 | 16;

/** The parameter the SpO2 area shows (L15-SPO-006). */
export type Spo2Parameter = "spo2" | "cohb" | "methb";

/** The context of the spo2 region. */
export interface Spo2Context {
  /** The parameter the area shows now; the `Parameter` row of the area menu opens on it (OQ-356). */
  readonly parameter: Spo2Parameter;
  /** `SpO2 Volume` 0 to 10 (OQ-192): 5 when the setup tone is on, else 0, at every power on. */
  readonly volume: number;
  readonly sensitivity: Spo2Sensitivity;
  readonly averagingS: Spo2Averaging;
  /** The area went inactive 10 s after the sensor was missed (SP05). */
  readonly inactive: boolean;
  /** Time in milliseconds when a pulse was lost; the values dash after the averaging time (SP07). */
  readonly pulseLostAtMs: number | undefined;
  /** ALARMS was pressed during an advisory: the tone is silenced (SP13). */
  readonly advisorySilenced: boolean;
}

/** The CO2 scale in mmHg: `autoscale` or the span 0 to 20, 0 to 50 or 0 to 100 (L15-CO2-003). */
export type Co2Scale = "autoscale" | 20 | 50 | 100;

/** The context of the co2 region. */
export interface Co2Context {
  readonly scale: Co2Scale;
  /** The detected breaths, oldest first; EtCO2 and RR are worked out from them at the time they are shown (L15-CO2-002). */
  readonly breaths: readonly Breath[];
  /** Time in milliseconds from which the no-breath time counts: the last breath, or the start of monitoring; `undefined` while no CO2 line is ready. */
  readonly apneaSinceMs: number | undefined;
}

/** The context of the three monitoring regions. */
export interface MonitoringContext {
  readonly ecg: EcgContext;
  readonly spo2: Spo2Context;
  readonly co2: Co2Context;
}

/** Volume the SpO2 pulse tone starts at when the setup option is on (OQ-192). */
export const SPO2_TONE_START_VOLUME = 5;

/**
 * The monitoring state of a device that has just been switched on.
 *
 * @param channel1 - What channel 1 shows (from the settings).
 * @param spo2Tone - The setup option `SpO2 tone`.
 * @param qrsVolume - The QRS volume the power-on starts with (`simulation.qrsVolumeAtPowerOn`, L15-SET-212; 0 on the device).
 * @param nowMs - Session time in milliseconds.
 * @returns The state at power on: size `x1.0`, QRS volume per the setup, SpO2 volume per the setup, no beats, no breaths.
 */
export function initialMonitoring(
  channel1: Ch1Source,
  spo2Tone: boolean,
  qrsVolume: number,
  nowMs: number,
): MonitoringContext {
  return {
    ecg: {
      sizeIndex: DEFAULT_SIZE_INDEX,
      qrsVolume,
      timeline: [{ fromMs: nowMs, source: channel1, sizeIndex: DEFAULT_SIZE_INDEX }],
      sourceLost: false,
      offLabels: [],
      beats: [],
      firstBeatAtMs: undefined,
      hrReady: false,
      hrBpm: undefined,
      lastQrsAtMs: undefined,
    },
    spo2: {
      parameter: "spo2",
      volume: spo2Tone ? SPO2_TONE_START_VOLUME : 0,
      sensitivity: "normal",
      averagingS: 8,
      inactive: false,
      pulseLostAtMs: undefined,
      advisorySilenced: false,
    },
    co2: {
      scale: "autoscale",
      breaths: [],
      apneaSinceMs: undefined,
    },
  };
}
