import { GATE_OFF, withGate } from "./gate.js";

import type { Co2Look } from "./co2-look.js";
import type { Co2Settings } from "./co2-settings.js";
import type { Gate } from "./gate.js";

/** From every switch-on, and back to `Measure`, the module starts for this long (D3-CO2-002, D3-CO2-015). */
export const CO2_STARTUP_MS = 20_000;

/** After the start-up, and at each later attach of the sampling line, the module zeroes for this long (D3-CO2-003). */
export const CO2_ZEROING_MS = 10_000;

/** `Apnea Time` before the first look: the factory value (D3-SET-154). */
const DEFAULT_APNEA_TIME_S = 20;

/** The phase of the module (D3-CO2-002, D3-CO2-003, D3-CO2-015). */
export type Co2Phase = "standby" | "startup" | "zeroing" | "measuring";

/** The values of one breath: EtCO2 and FiCO2 in mmHg, awRR in breaths per minute (D3-CO2-004). */
export interface BreathValues {
  readonly etco2: number;
  readonly rr: number;
  readonly fi: number;
  /** The session time of the first sample of the exhalation that ended: the breath counts only if it rose after the zeroing (D3-CO2-006, OQ-2432). */
  readonly riseAt: number;
}

/** The CO2 channel (04, "CO2"): the module phases, the sampling line, the breath values and the apnea display. */
export interface Co2Channel {
  /** The module is in `Standby` (D3-CO2-015). */
  readonly standby: boolean;
  /** When the start-up began; `undefined` in `Standby`. */
  readonly startAt: number | undefined;
  /** The zeroing runs from this time to {@link Co2Channel.zeroUntil}. */
  readonly zeroFrom: number | undefined;
  readonly zeroUntil: number | undefined;
  /** The sampling line was attached at the last look (`attachments.co2Line`). */
  readonly lineOn: boolean;
  /**
   * The time the apnea time counts from (D3-CO2-007): the end of the last breath, or the first CO2 of
   * compressions without a breath, or the end of the zeroing after the line was put on again;
   * `undefined` before the module measured any CO2. It stays while the line is off.
   */
  readonly apneaFromAt: number | undefined;
  /** No breath for `Apnea Time`, with the line on or off (D3-CO2-007); the alarm `CO2 Apnea` follows it. */
  readonly apnea: boolean;
  /** The values shown in mmHg and breaths per minute, `undefined` for no value (D3-CO2-004). */
  readonly etco2: number | undefined;
  readonly awrr: number | undefined;
  readonly fi: number | undefined;
  /** The time the values got their present state after no value; the alarm system reads it. */
  readonly valuesSince: number | undefined;
  /** The phase at the last look: the prompt of the bottom row reads it (D3-MSG-004). */
  readonly phase: Co2Phase;
  /** `Apnea Time` in seconds at the last look: the next edge of the channel depends on it. */
  readonly apneaTimeS: number;
  /** The history of the capnogram row: whether it showed its trace (D3-CO2-005 to D3-CO2-007). */
  readonly gate: Gate;
}

/**
 * The channel at the start of the module: the start-up begins now (D3-CO2-002), or the module stands
 * by (D3-CO2-015).
 *
 * @param nowMs - The time the module starts.
 * @param standby - `Operating Mode` is `Standby`.
 * @returns The channel.
 */
export function freshCo2(nowMs: number, standby = false): Co2Channel {
  return {
    standby,
    startAt: standby ? undefined : nowMs,
    zeroFrom: standby ? undefined : nowMs + CO2_STARTUP_MS,
    zeroUntil: standby ? undefined : nowMs + CO2_STARTUP_MS + CO2_ZEROING_MS,
    lineOn: false,
    apneaFromAt: undefined,
    apnea: false,
    etco2: undefined,
    awrr: undefined,
    fi: undefined,
    valuesSince: undefined,
    phase: standby ? "standby" : "startup",
    apneaTimeS: DEFAULT_APNEA_TIME_S,
    gate: GATE_OFF,
  };
}

/** The channel while the device does not run it. */
export const IDLE_CO2: Co2Channel = freshCo2(0, true);

/**
 * The phase of the module at a time (D3-CO2-002, D3-CO2-003, D3-CO2-015).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `startup` for 20 s from the start, then `zeroing`, then `measuring`.
 */
export function co2PhaseOf(state: Co2Channel, nowMs: number): Co2Phase {
  if (state.standby || state.startAt === undefined) {
    return "standby";
  }
  if (nowMs < state.startAt + CO2_STARTUP_MS) {
    return "startup";
  }
  const zeroing =
    state.zeroFrom !== undefined &&
    state.zeroUntil !== undefined &&
    nowMs >= state.zeroFrom &&
    nowMs < state.zeroUntil;
  return zeroing ? "zeroing" : "measuring";
}

/** The values the channel shows when it has none. */
const NO_VALUES = { etco2: undefined, awrr: undefined, fi: undefined, valuesSince: undefined };

/** The module goes to `Standby` or comes back to `Measure` (D3-CO2-015): back runs the start-up again. */
function withMode(state: Co2Channel, settings: Co2Settings, nowMs: number): Co2Channel {
  const standby = settings.operatingMode === "standby";
  if (standby === state.standby) {
    return state;
  }
  return {
    ...freshCo2(nowMs, standby),
    lineOn: state.lineOn,
    gate: state.gate,
  };
}

/**
 * The line goes on or off (D3-CO2-003, D3-CO2-005, D3-CO2-006): off gives no values and the apnea time
 * goes on (D3-CO2-007); an attach after the start-up zeroes, and the apnea time that has not ended
 * counts from the end of that zeroing, since the module cannot see a breath before it.
 */
function withLine(state: Co2Channel, lineOn: boolean, nowMs: number): Co2Channel {
  if (lineOn === state.lineOn) {
    return state;
  }
  if (!lineOn) {
    return { ...state, lineOn, ...NO_VALUES };
  }
  const startupOver = state.startAt !== undefined && nowMs >= state.startAt + CO2_STARTUP_MS;
  const zeroing = co2PhaseOf(state, nowMs) === "zeroing";
  if (state.standby || !startupOver || zeroing) {
    return { ...state, lineOn };
  }
  const zeroUntil = nowMs + CO2_ZEROING_MS;
  return {
    ...state,
    lineOn,
    zeroFrom: nowMs,
    zeroUntil,
    apneaFromAt: state.apneaFromAt === undefined ? undefined : zeroUntil,
  };
}

/** The time the apnea begins: `Apnea Time` after {@link Co2Channel.apneaFromAt} (D3-CO2-007). */
function apneaAt(state: Co2Channel): number | undefined {
  return state.apneaFromAt === undefined ? undefined : state.apneaFromAt + state.apneaTimeS * 1000;
}

/** The apnea begins `Apnea Time` after the last breath, whether the line is on or off (D3-CO2-007). */
function withApnea(state: Co2Channel, nowMs: number): Co2Channel {
  const due = apneaAt(state);
  return !state.apnea && due !== undefined && nowMs >= due ? { ...state, apnea: true } : state;
}

/**
 * The values without a new breath, while the module measures with the line on (D3-CO2-007,
 * D3-CO2-013): EtCO2 follows the CO2 of compressions without breaths, also during an apnea; otherwise
 * an apnea shows `0`. awRR is `0` during an apnea, for compressions are no breaths.
 */
function withValues(
  state: Co2Channel,
  compressionEtco2: number | undefined,
  nowMs: number,
): Co2Channel {
  if (!state.apnea && compressionEtco2 === undefined) {
    return state;
  }
  return {
    ...state,
    etco2: Math.round(compressionEtco2 ?? 0),
    awrr: state.apnea ? 0 : state.awrr,
    valuesSince: state.valuesSince ?? nowMs,
    apneaFromAt: state.apneaFromAt ?? nowMs,
  };
}

/**
 * Brings the channel up to date: `Operating Mode`, the line going on or off, the phases of the module,
 * the apnea display and the history of the capnogram row (D3-CO2-002 to D3-CO2-007, D3-CO2-015).
 *
 * @param state - The channel.
 * @param look - The sampling line and the CO2 of compressions.
 * @param settings - The CO2 settings in force.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceCo2(
  state: Co2Channel,
  look: Co2Look,
  settings: Co2Settings,
  nowMs: number,
): Co2Channel {
  const moded = withMode(state, settings, nowMs);
  const lined = withLine({ ...moded, apneaTimeS: settings.apneaTimeS }, look.lineOn, nowMs);
  const phase = co2PhaseOf(lined, nowMs);
  const timed = withApnea(lined, nowMs);
  const measures = phase === "measuring" && timed.lineOn;
  const valued = measures ? withValues(timed, look.compressionEtco2, nowMs) : timed;
  const shown = measures && (!valued.apnea || look.compressionEtco2 !== undefined);
  return { ...valued, phase, gate: withGate(valued.gate, shown, nowMs) };
}

/**
 * The end of a breath (D3-CO2-004, D3-CO2-006, D3-CO2-007): EtCO2 and awRR are updated, FiCO2 comes
 * from the capnogram and an apnea ends. A breath during the start-up or the zeroing, in
 * `Standby` or without a line counts for nothing, and so does a breath that rose above the threshold
 * before the zeroing ended: the values come with the first complete breath after the zeroing
 * (D3-CO2-006, OQ-2432).
 *
 * @param state - The channel.
 * @param breath - The values of the breath.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function onBreathEnd(state: Co2Channel, breath: BreathValues, nowMs: number): Co2Channel {
  if (!state.lineOn || co2PhaseOf(state, nowMs) !== "measuring") {
    return state;
  }
  if (state.zeroUntil !== undefined && breath.riseAt < state.zeroUntil) {
    return state;
  }
  return {
    ...state,
    apnea: false,
    apneaFromAt: nowMs,
    etco2: Math.round(breath.etco2),
    awrr: Math.round(breath.rr),
    fi: Math.round(breath.fi),
    valuesSince: state.valuesSince ?? nowMs,
    gate: withGate(state.gate, true, nowMs),
  };
}

/**
 * The next time the channel changes by itself: the end of the start-up, the end of the zeroing and
 * the start of the apnea.
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns A time in milliseconds, or `undefined` for none.
 */
export function co2Deadline(state: Co2Channel, nowMs: number): number | undefined {
  if (state.standby || state.startAt === undefined) {
    return undefined;
  }
  const apnea = state.apnea ? undefined : apneaAt(state);
  const times = [state.startAt + CO2_STARTUP_MS, state.zeroFrom, state.zeroUntil, apnea].filter(
    (time): time is number => time !== undefined && time > nowMs,
  );
  return times.length === 0 ? undefined : Math.min(...times);
}
