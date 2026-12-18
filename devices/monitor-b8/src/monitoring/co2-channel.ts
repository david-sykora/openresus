import type { MessageKey } from "../messages/message-catalogue.js";

/** After every switch-on the CO2 module calibrates for this long (B8-CO2-001, OQ-1187). */
export const CO2_CALIBRATION_MS = 20_000;

/** The CO2 alarms are armed after this long of continuous measurement without apnea (B8-ALM-054). */
export const CO2_ARMING_MS = 60_000;

/** The CO2 alarms arm only once the displayed RR has been at least this many breaths per minute (B8-ALM-054). */
export const CO2_ARMING_MIN_RR = 3;

/** The displayed CO2 values (B8-CO2-002). */
export interface Co2Values {
  readonly etco2: number | undefined;
  readonly fi: number | undefined;
  readonly rr: number | undefined;
}

/** The CO2 channel (04, "CO2 and respiration rate"). */
export interface Co2Channel {
  /** The time the calibration ends (B8-CO2-001). */
  readonly calibratedAt: number;
  /** When the sampling line was attached; `undefined` while it is off (B8-CO2-008). */
  readonly lineOnAt: number | undefined;
  /** Values were shown since switch-on: a line taken off gives `Check sample line` (B8-CO2-010). */
  readonly seen: boolean;
  /** The end of the last breath. */
  readonly lastBreathEndAt: number | undefined;
  readonly values: Co2Values;
  /** No breath for the apnea limit: RR shows `0`, and EtCO2 too without compressions (B8-CO2-012). */
  readonly apnea: boolean;
  /** Chest compressions without ventilation give the EtCO2 that shows (B8-CO2-005). */
  readonly compressing: boolean;
  /** Since when the measurement counts towards the arming of the CO2 alarms (B8-ALM-054). */
  readonly armingFrom: number | undefined;
  /** The EtCO2 the server gave at the last look, for `Over scale` (B8-CO2-006). */
  readonly serverEtco2: number;
}

/** What the channel reads from the patient and the settings. */
export interface Co2Input {
  readonly lineOn: boolean;
  readonly etco2: number;
  /** Chest compressions run and the patient gets no breath: the compressions alone move CO2 (B8-CO2-005). */
  readonly compressionsOnly: boolean;
  /** The apnea limit in seconds (`alarms.apneaLimitS`). */
  readonly apneaLimitS: number;
}

/** The channel at a switch-on: calibrating, nothing seen (B8-CO2-001). */
export function freshCo2(nowMs: number): Co2Channel {
  return {
    calibratedAt: nowMs + CO2_CALIBRATION_MS,
    lineOnAt: undefined,
    seen: false,
    lastBreathEndAt: undefined,
    values: { etco2: undefined, fi: undefined, rr: undefined },
    apnea: false,
    compressing: false,
    armingFrom: undefined,
    serverEtco2: 0,
  };
}

/** The calibration is over and the line is attached (B8-CO2-009). */
function measuring(state: Co2Channel, nowMs: number): boolean {
  return state.lineOnAt !== undefined && nowMs >= state.calibratedAt;
}

/** The time the apnea limit runs out: it counts from the latest of the line, the end of the calibration and the last breath (B8-CO2-012, OQ-1445). */
function apneaAt(state: Co2Channel, limitS: number): number {
  return (
    Math.max(state.lineOnAt ?? 0, state.calibratedAt, state.lastBreathEndAt ?? 0) + limitS * 1000
  );
}

/** The arming starts once the displayed RR is at least 3 (B8-ALM-054). */
function withArming(state: Co2Channel, nowMs: number): Co2Channel {
  const rr = state.values.rr ?? 0;
  return state.armingFrom === undefined && !state.apnea && rr >= CO2_ARMING_MIN_RR
    ? { ...state, armingFrom: nowMs }
    : state;
}

/**
 * The EtCO2 of chest compressions without ventilation (B8-CO2-005): it shows at once and follows
 * the server, also during the apnea display, because a compression is no breath. When the
 * compressions stop during the apnea, EtCO2 goes to `0` (B8-CO2-012).
 */
function withCompressions(state: Co2Channel, input: Co2Input, nowMs: number): Co2Channel {
  if (input.compressionsOnly && measuring(state, nowMs)) {
    const values = { ...state.values, etco2: Math.round(input.etco2) };
    return { ...state, compressing: true, seen: true, values };
  }
  if (!state.compressing) {
    return state;
  }
  const values = state.apnea ? { ...state.values, etco2: 0 } : state.values;
  return { ...state, compressing: false, values };
}

/**
 * Brings the channel up to date: the line going on or off, the end of the calibration, the apnea
 * display and the EtCO2 of chest compressions (B8-CO2-001, B8-CO2-005, B8-CO2-008, B8-CO2-010,
 * B8-CO2-012).
 *
 * @param state - The channel.
 * @param input - The line, the server EtCO2, the compressions and the apnea limit.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceCo2(state: Co2Channel, input: Co2Input, nowMs: number): Co2Channel {
  return withCompressions(advanceLineAndApnea(state, input, nowMs), input, nowMs);
}

/** The line going on or off, the end of the calibration and the start of the apnea display. */
function advanceLineAndApnea(state: Co2Channel, input: Co2Input, nowMs: number): Co2Channel {
  const looked: Co2Channel = { ...state, serverEtco2: input.etco2 };
  if (!input.lineOn) {
    return state.lineOnAt === undefined
      ? looked
      : {
          ...looked,
          lineOnAt: undefined,
          lastBreathEndAt: undefined,
          values: { etco2: undefined, fi: undefined, rr: undefined },
          apnea: false,
          compressing: false,
          armingFrom: undefined,
        };
  }
  const attached: Co2Channel =
    state.lineOnAt === undefined ? { ...looked, lineOnAt: nowMs } : looked;
  if (
    !measuring(attached, nowMs) ||
    attached.apnea ||
    nowMs < apneaAt(attached, input.apneaLimitS)
  ) {
    return withArming(attached, nowMs);
  }
  return {
    ...attached,
    apnea: true,
    seen: true,
    armingFrom: co2Armed(attached, nowMs) ? attached.armingFrom : undefined,
    values: { ...attached.values, etco2: 0, rr: 0 },
  };
}

/** What a breath brings: the server values at its end and FiCO2 from the capnogram. */
export interface BreathValues {
  readonly etco2: number;
  readonly rr: number;
  readonly fi: number;
}

/**
 * The end of a breath: EtCO2 and RR are updated, FiCO2 comes from the capnogram and the apnea
 * display ends (B8-CO2-003, B8-CO2-004, B8-CO2-009, B8-CO2-012). A breath during the calibration or
 * without a line counts for nothing.
 *
 * @param state - The channel.
 * @param breath - The values of the breath.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function onBreathEnd(state: Co2Channel, breath: BreathValues, nowMs: number): Co2Channel {
  if (!measuring(state, nowMs)) {
    return state;
  }
  return withArming(
    {
      ...state,
      seen: true,
      apnea: false,
      lastBreathEndAt: nowMs,
      values: {
        etco2: Math.round(breath.etco2),
        rr: Math.round(breath.rr),
        fi: Math.round(breath.fi),
      },
    },
    nowMs,
  );
}

/**
 * Whether the CO2 alarms are armed (B8-ALM-054): 60 s of continuous measurement
 * without apnea once the displayed RR has been at least 3 /min; never while the line is off. Once
 * armed they stay armed through an apnea display, so that `Apnea (CO2)` can be raised (OQ-1456).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `true` while armed.
 */
export function co2Armed(state: Co2Channel, nowMs: number): boolean {
  return (
    state.lineOnAt !== undefined &&
    state.armingFrom !== undefined &&
    nowMs >= state.armingFrom + CO2_ARMING_MS
  );
}

/**
 * The window message in the order `Calibrating`, `Check sample line`, `Apnea deactivated`
 * (B8-CO2-001, B8-CO2-010, B8-CO2-011).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns The message, or `undefined` for none.
 */
export function co2Message(state: Co2Channel, nowMs: number): MessageKey | undefined {
  if (nowMs < state.calibratedAt) {
    return "co2Calibrating";
  }
  if (state.lineOnAt === undefined) {
    return state.seen ? "checkSampleLine" : undefined;
  }
  return co2Armed(state, nowMs) ? undefined : "apneaDeactivated";
}

/**
 * Whether the capnogram runs: the calibration is over, the line is attached and there is no apnea,
 * or chest compressions move the CO2 during it (B8-CO2-001, B8-CO2-005, B8-CO2-008, B8-CO2-012).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `true` while the capnogram shows a trace.
 */
export function capnogramRunning(state: Co2Channel, nowMs: number): boolean {
  return measuring(state, nowMs) && (!state.apnea || state.compressing);
}

/**
 * The next time the channel changes by itself: the end of the calibration, the apnea limit and the
 * arming.
 *
 * @param state - The channel.
 * @param limitS - The apnea limit in seconds.
 * @param nowMs - The time of the clock.
 * @returns A time in milliseconds, or `undefined` for none.
 */
export function co2Deadline(state: Co2Channel, limitS: number, nowMs: number): number | undefined {
  const times: number[] = [];
  if (nowMs < state.calibratedAt) {
    times.push(state.calibratedAt);
  }
  if (state.lineOnAt !== undefined && !state.apnea) {
    times.push(apneaAt(state, limitS));
  }
  if (state.armingFrom !== undefined && nowMs < state.armingFrom + CO2_ARMING_MS) {
    times.push(state.armingFrom + CO2_ARMING_MS);
  }
  return times.length === 0 ? undefined : Math.min(...times);
}
