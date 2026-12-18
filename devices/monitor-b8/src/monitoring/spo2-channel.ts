import type { MessageKey } from "../messages/message-catalogue.js";

/** The pleth starts this long after the probe is put on (B8-SPO-003, OQ-1157). */
export const PLETH_START_MS = 2000;

/** The values appear this long after the probe is put on (B8-SPO-003, OQ-1157). */
export const SPO2_VALUES_MS = 8000;

/** SpO2 and PR are sampled once per second (B8-SPO-002). */
export const SPO2_SAMPLE_MS = 1000;

/** A perfusion index of at least this many percent gives three asterisks (B8-SPO-004). */
export const PI_THREE_STARS = 1;

/** A perfusion index below this many percent gives one asterisk and `Low perfusion` (B8-SPO-004, B8-SPO-013). */
export const PI_LOW = 0.3;

/** One sample of the server values, taken once per second. */
export interface Spo2Sample {
  /** The time of the sample. */
  readonly at: number;
  readonly spo2: number;
  /** The pulse rate; `undefined` when the patient had no pulse at the sample. */
  readonly pr: number | undefined;
}

/** The displayed SpO2 and pulse rate (B8-SPO-002). */
export interface Spo2Values {
  readonly spo2: number | undefined;
  readonly pr: number | undefined;
}

/** What the signal looked like at the last look, for the indicator and the window message (B8-SPO-004, B8-SPO-012 to B8-SPO-014). */
export interface Spo2Signal {
  readonly perfusionIndex: number;
  readonly motion: boolean;
  readonly pulsePresent: boolean;
}

/** The SpO2 channel (04, "SpO2"). */
export interface Spo2Channel {
  /** When the probe was put on; `undefined` while it is off (B8-SPO-003). */
  readonly probeOnAt: number | undefined;
  /** Values were shown since switch-on: a probe taken off gives `Probe off` (B8-SPO-011). */
  readonly seen: boolean;
  /** The 1 s samples of the last averaging time. */
  readonly samples: readonly Spo2Sample[];
  /** When the next 1 s sample is taken, on the grid of the probe-on time (OQ-1444). */
  readonly nextSampleAt: number | undefined;
  readonly values: Spo2Values;
  readonly signal: Spo2Signal;
}

/** What the channel reads from the patient and the settings. */
export interface Spo2Input {
  readonly probeOn: boolean;
  readonly spo2: number;
  readonly hr: number;
  readonly signal: Spo2Signal;
  /** The `Averaging` setting in seconds. */
  readonly averagingS: number;
}

/** The channel at a switch-on: no probe seen (B8-SPO-010). */
export const FRESH_SPO2: Spo2Channel = {
  probeOnAt: undefined,
  seen: false,
  samples: [],
  nextSampleAt: undefined,
  values: { spo2: undefined, pr: undefined },
  signal: { perfusionIndex: 0, motion: false, pulsePresent: false },
};

const NO_VALUES: Spo2Values = { spo2: undefined, pr: undefined };

/** The mean of the samples with a pulse over the averaging time, rounded (B8-SPO-002). */
function averaged(samples: readonly Spo2Sample[], nowMs: number, averagingS: number): Spo2Values {
  const inWindow = samples.filter((sample) => sample.at > nowMs - averagingS * SPO2_SAMPLE_MS);
  const pulses = inWindow.filter((sample) => sample.pr !== undefined);
  if (pulses.length === 0) {
    return NO_VALUES;
  }
  const mean = (values: readonly number[]): number =>
    Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  return {
    spo2: mean(pulses.map((sample) => sample.spo2)),
    pr: mean(pulses.flatMap((sample) => (sample.pr === undefined ? [] : [sample.pr]))),
  };
}

/** Takes the 1 s sample that is due and averages (B8-SPO-002, B8-SPO-003). */
function sampled(
  state: Spo2Channel,
  input: Spo2Input,
  probeOnAt: number,
  nowMs: number,
): Spo2Channel {
  const due = state.nextSampleAt ?? probeOnAt;
  if (nowMs < due) {
    return state;
  }
  const steps = Math.floor((nowMs - due) / SPO2_SAMPLE_MS) + 1;
  const sample: Spo2Sample = {
    at: nowMs,
    spo2: input.spo2,
    pr: input.signal.pulsePresent ? input.hr : undefined,
  };
  const samples = [...state.samples, sample].filter(
    (kept) => kept.at > nowMs - input.averagingS * SPO2_SAMPLE_MS,
  );
  const shown = nowMs >= probeOnAt + SPO2_VALUES_MS;
  const values = shown ? averaged(samples, nowMs, input.averagingS) : NO_VALUES;
  return {
    ...state,
    samples,
    nextSampleAt: due + steps * SPO2_SAMPLE_MS,
    values,
    seen: state.seen || values.spo2 !== undefined,
  };
}

/**
 * Brings the channel up to date: the probe going on or off, the 1 s samples, the values 8 s after
 * the probe is on and the last look at the signal (B8-SPO-002, B8-SPO-003, B8-SPO-010 to
 * B8-SPO-014).
 *
 * @param state - The channel.
 * @param input - The probe, the server values and the averaging time.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceSpo2(state: Spo2Channel, input: Spo2Input, nowMs: number): Spo2Channel {
  const looked: Spo2Channel = { ...state, signal: input.signal };
  if (!input.probeOn) {
    return state.probeOnAt === undefined
      ? looked
      : {
          ...looked,
          probeOnAt: undefined,
          samples: [],
          nextSampleAt: undefined,
          values: NO_VALUES,
        };
  }
  const probeOnAt = state.probeOnAt ?? nowMs;
  const started: Spo2Channel =
    state.probeOnAt === undefined
      ? { ...looked, probeOnAt, samples: [], nextSampleAt: nowMs }
      : looked;
  return sampled(started, input, probeOnAt, nowMs);
}

/**
 * Whether the pleth runs: the probe has been on for 2 s and the patient has a pulse (B8-SPO-003,
 * B8-SPO-012).
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `true` while the pleth shows a trace.
 */
export function plethRunning(state: Spo2Channel, nowMs: number): boolean {
  return (
    state.probeOnAt !== undefined &&
    nowMs >= state.probeOnAt + PLETH_START_MS &&
    state.signal.pulsePresent
  );
}

/**
 * The window message of the SpO2 window in the order `Probe off`, `No pulse`, `Low perfusion`,
 * `Artifact` (B8-SPO-011 to B8-SPO-014).
 *
 * @param state - The channel.
 * @returns The message, or `undefined` for none.
 */
export function spo2Message(state: Spo2Channel): MessageKey | undefined {
  const { signal } = state;
  if (state.probeOnAt === undefined) {
    return state.seen ? "probeOff" : undefined;
  }
  if (!signal.pulsePresent) {
    return "noPulse";
  }
  if (signal.perfusionIndex < PI_LOW) {
    return "lowPerfusion";
  }
  return signal.motion ? "spo2Artifact" : undefined;
}

/**
 * The signal indicator (B8-SPO-004): three asterisks from a perfusion index of 1 %, two from 0.3 %,
 * one below that or with motion, none without a value.
 *
 * @param state - The channel.
 * @returns The number of asterisks, 0 to 3.
 */
export function spo2Stars(state: Spo2Channel): 0 | 1 | 2 | 3 {
  const { signal } = state;
  if (state.values.spo2 === undefined) {
    return 0;
  }
  if (signal.motion || signal.perfusionIndex < PI_LOW) {
    return 1;
  }
  return signal.perfusionIndex >= PI_THREE_STARS ? 3 : 2;
}

/**
 * The next time the channel changes by itself: the pleth start and the next 1 s sample.
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns A time in milliseconds, or `undefined` for none.
 */
export function spo2Deadline(state: Spo2Channel, nowMs: number): number | undefined {
  if (state.probeOnAt === undefined) {
    return undefined;
  }
  const pleth = state.probeOnAt + PLETH_START_MS;
  const times = [state.nextSampleAt ?? nowMs, ...(nowMs < pleth ? [pleth] : [])];
  return Math.min(...times);
}
