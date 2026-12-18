import { PI_LOW_PERCENT } from "../monitoring/spo2-channel.js";

import type { PromptEntry } from "../messages/prompt-area.js";
import type { Co2Channel } from "../monitoring/co2-channel.js";
import type { Co2Settings } from "../monitoring/co2-settings.js";
import type { Gate } from "../monitoring/gate.js";
import type { Spo2Channel } from "../monitoring/spo2-channel.js";
import type { Spo2Settings } from "../monitoring/spo2-settings.js";
import type { ContextHolder } from "./context-holder.js";

/** The SpO2 settings in force (D3-PWR-091): what the menus changed since switch-on. */
export function spo2SettingsOf(snapshot: ContextHolder): Spo2Settings {
  return snapshot.context.traineeSettings.spo2;
}

/** The CO2 settings in force (D3-PWR-091). */
export function co2SettingsOf(snapshot: ContextHolder): Co2Settings {
  return snapshot.context.traineeSettings.co2;
}

/** The SpO2 channel: the probe, the averaged values and the history of the pleth row. */
export function spo2ChannelOf(snapshot: ContextHolder): Spo2Channel {
  return snapshot.context.monitoring.spo2;
}

/** The CO2 channel: the module phases, the breath values and the history of the capnogram row. */
export function co2ChannelOf(snapshot: ContextHolder): Co2Channel {
  return snapshot.context.monitoring.co2;
}

/** The history of the pleth row (D3-SPO-004 to D3-SPO-006). */
export function plethGateOf(snapshot: ContextHolder): Gate {
  return spo2ChannelOf(snapshot).gate;
}

/** The history of the capnogram row (D3-CO2-002 to D3-CO2-007). */
export function co2GateOf(snapshot: ContextHolder): Gate {
  return co2ChannelOf(snapshot).gate;
}

/**
 * What the alarm system needs from SpO2 and PR. The selector raises no alarm.
 */
export interface Spo2Facts {
  /** The displayed SpO2 in percent, or `undefined` for no value (D3-SPO-003). */
  readonly spo2: number | undefined;
  /** The session time at which SpO2 got its present value after no value; `undefined` while it has none. */
  readonly spo2Since: number | undefined;
  /** The displayed PR in bpm, or `undefined` for no value (D3-SPO-003). */
  readonly pr: number | undefined;
  /** The session time at which PR got its present value after no value. */
  readonly prSince: number | undefined;
  /** `SpO2 Sensor Off` is active: no probe is on, also since switch-on (D3-SPO-005). */
  readonly sensorOff: boolean;
  /** The probe is on and the patient has no pulse: the pleth is flat (D3-SPO-006); the alarm system raises `No Pulse`. */
  readonly noPulse: boolean;
  /** `SpO2 Low Perf` is active: a perfusion index below 0.3 % with a pulse (D3-SPO-007). */
  readonly lowPerf: boolean;
  /** `SpO2 Interference` is active: motion with the probe on (D3-SPO-008). */
  readonly interference: boolean;
  /** `NIBP Simul` (D3-SPO-022): the alarm system holds the SpO2 alarms during a NIBP measurement when it is on. */
  readonly nibpSimul: boolean;
}

/**
 * The SpO2 and PR facts of the machine state: pure selectors for the alarm system.
 *
 * @param snapshot - The state of the machine.
 * @returns The facts.
 */
export function spo2FactsOf(snapshot: ContextHolder): Spo2Facts {
  const channel = spo2ChannelOf(snapshot);
  const { signal } = channel;
  const pulse = signal.pulsePresent && signal.spo2 !== null;
  return {
    spo2: channel.spo2,
    spo2Since: channel.spo2Since,
    pr: channel.pr,
    prSince: channel.prSince,
    sensorOff: !signal.probeOn,
    noPulse: signal.probeOn && !pulse,
    lowPerf:
      signal.probeOn &&
      pulse &&
      signal.perfusionIndex !== null &&
      signal.perfusionIndex < PI_LOW_PERCENT,
    interference: signal.probeOn && signal.motion,
    nibpSimul: spo2SettingsOf(snapshot).nibpSimul,
  };
}

/** What the alarm system needs from CO2. */
export interface Co2Facts {
  /** The displayed EtCO2 in mmHg, or `undefined` for no value; `0` in an apnea without compressions (D3-CO2-004, D3-CO2-007, D3-CO2-013). */
  readonly etco2: number | undefined;
  /** The displayed awRR in breaths per minute. */
  readonly awrr: number | undefined;
  /** The displayed FiCO2 in mmHg. */
  readonly fi: number | undefined;
  /** The session time at which the values got their present state after no value. */
  readonly valuesSince: number | undefined;
  /** No breath for `Apnea Time`, with the line on or off (D3-CO2-007): the alarm `CO2 Apnea` follows. */
  readonly apnea: boolean;
  /** The sampling line is attached. */
  readonly lineOn: boolean;
  /** The module measures: neither starting, zeroing nor in `Standby` (D3-CO2-002, D3-CO2-003, D3-CO2-015). */
  readonly measuring: boolean;
}

/**
 * The CO2 facts of the machine state: pure selectors for the alarm system.
 *
 * @param snapshot - The state of the machine.
 * @returns The facts.
 */
export function co2FactsOf(snapshot: ContextHolder): Co2Facts {
  const channel = co2ChannelOf(snapshot);
  return {
    etco2: channel.etco2,
    awrr: channel.awrr,
    fi: channel.fi,
    valuesSince: channel.valuesSince,
    apnea: channel.apnea,
    lineOn: channel.lineOn,
    measuring: channel.phase === "measuring",
  };
}

/**
 * The prompts of 04 that the CO2 module owns (D3-CO2-002, D3-CO2-003, D3-MSG-004): `CO2 Startup`
 * for the start-up and `CO2 Zeroing` for the zeroing.
 *
 * @param snapshot - The state of the machine.
 * @returns The prompt entries that apply now.
 */
export function co2PromptsOf(snapshot: ContextHolder): readonly PromptEntry[] {
  const channel = co2ChannelOf(snapshot);
  if (channel.phase === "startup" && channel.startAt !== undefined) {
    return [{ key: "co2Startup", startedAt: channel.startAt }];
  }
  if (channel.phase === "zeroing" && channel.zeroFrom !== undefined) {
    return [{ key: "co2Zeroing", startedAt: channel.zeroFrom }];
  }
  return [];
}

/** What `spo2Block` shows besides its shell (D3-SPO-001): the value and the perfusion bar. */
export interface Spo2BlockContent {
  /** The SpO2 in percent, or `undefined` for no value. */
  readonly value: number | undefined;
  /** The perfusion index of the last pulse in percent; 0 without a value (D3-SPO-011). */
  readonly barPercent: number;
}

/** What `prBlock` shows besides its shell (D3-SPO-002). */
export interface PrBlockContent {
  /** The PR in bpm, or `undefined` for no value. */
  readonly value: number | undefined;
}

/** What `co2Block` shows besides its shell (D3-CO2-001): EtCO2, awRR and FiCO2 in mmHg and breaths per minute. */
export interface Co2BlockContent {
  readonly etco2: number | undefined;
  readonly awrr: number | undefined;
  readonly fi: number | undefined;
}

/** What the measuring blocks show. */
export interface MeasuredContent {
  readonly spo2: Spo2BlockContent;
  readonly pr: PrBlockContent;
  readonly co2: Co2BlockContent;
}

/**
 * The content of the SpO2, PR and CO2 blocks (D3-SPO-001, D3-SPO-002, D3-CO2-001). A measurement
 * continues while its block is not shown, so the content is the one of the channels (D3-ECG-248).
 *
 * @param snapshot - The state of the machine.
 * @returns The content.
 */
export function measuredContentOf(snapshot: ContextHolder): MeasuredContent {
  const spo2 = spo2ChannelOf(snapshot);
  const co2 = co2ChannelOf(snapshot);
  return {
    spo2: { value: spo2.spo2, barPercent: spo2.barPercent },
    pr: { value: spo2.pr },
    co2: { etco2: co2.etco2, awrr: co2.awrr, fi: co2.fi },
  };
}
