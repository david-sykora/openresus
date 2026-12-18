import type { PatientSnapshot } from "@openresus/protocol";

import { GATE_OFF, withGate } from "./gate.js";
import { averagingMsOf } from "./spo2-settings.js";

import type { Gate } from "./gate.js";
import type { Spo2Settings } from "./spo2-settings.js";

/** The pleth starts this long after the probe is put on (D3-SPO-004, OQ-2165). */
export const PLETH_START_MS = 2000;

/** SpO2 and PR are sampled once per second while the probe is on and the patient has a pulse (D3-SPO-003). */
export const SPO2_SAMPLE_MS = 1000;

/** A perfusion index below this many percent with a pulse is `SpO2 Low Perf` (D3-SPO-007, OQ-2167). */
export const PI_LOW_PERCENT = 0.3;

/** A perfusion index of this many percent or more fills the perfusion bar (D3-SPO-011, OQ-2166). */
export const PI_BAR_FULL_PERCENT = 10;

/** PR shows no value outside this range in bpm (D3-SPO-003). */
export const PR_MIN_BPM = 20;
export const PR_MAX_BPM = 300;

/** What the channel reads from the patient (D3-SPO-003 to D3-SPO-008, 04 "Server interface"). */
export interface Spo2Look {
  /** `attachments.spo2Probe`. */
  readonly probeOn: boolean;
  /** The server `spo2`; `null` without a pulse. */
  readonly spo2: number | null;
  /** The server `hr`, the pulse rate measured by SpO2. */
  readonly hr: number | null;
  /** The server `perfusionIndex` in percent. */
  readonly perfusionIndex: number | null;
  /** `flags.motion`. */
  readonly motion: boolean;
  /** `flags.pulsePresent`. */
  readonly pulsePresent: boolean;
}

/** A probe that is off: what the channel reads while no patient or no probe is there. */
export const NO_SPO2_LOOK: Spo2Look = {
  probeOn: false,
  spo2: null,
  hr: null,
  perfusionIndex: null,
  motion: false,
  pulsePresent: false,
};

/**
 * What the SpO2 channel reads from a snapshot.
 *
 * @param patient - The latest snapshot, or `undefined` before the first one.
 * @returns The look.
 */
export function spo2LookOf(patient: PatientSnapshot | undefined): Spo2Look {
  return patient === undefined
    ? NO_SPO2_LOOK
    : {
        probeOn: patient.attachments.spo2Probe,
        spo2: patient.vitals.spo2,
        hr: patient.vitals.hr,
        perfusionIndex: patient.vitals.perfusionIndex,
        motion: patient.flags.motion,
        pulsePresent: patient.flags.pulsePresent,
      };
}

/** One sample of the server values, taken once per second (D3-SPO-003). */
interface Spo2Sample {
  readonly at: number;
  readonly spo2: number;
  /** The pulse rate of the sample; `undefined` when the server gave none. */
  readonly pr: number | undefined;
}

/** The SpO2 channel (04, "SpO2 and PR"): the probe, the 1 s samples, the averaged values and the pleth. */
export interface Spo2Channel {
  /** When the probe was put on; `undefined` while it is off (D3-SPO-004, D3-SPO-005). */
  readonly probeOnAt: number | undefined;
  /** The 1 s samples of the last averaging time. */
  readonly samples: readonly Spo2Sample[];
  /** When the next 1 s sample is taken, on the grid of the probe-on time. */
  readonly nextSampleAt: number | undefined;
  /** The SpO2 shown in percent, or `undefined` for no value (D3-SPO-003). */
  readonly spo2: number | undefined;
  /** The PR shown in bpm, or `undefined` for no value (D3-SPO-003). */
  readonly pr: number | undefined;
  /** The time SpO2 got its present value after no value; the alarm system reads it. */
  readonly spo2Since: number | undefined;
  /** The time PR got its present value after no value. */
  readonly prSince: number | undefined;
  /** The perfusion index of the last pleth pulse in percent while SpO2 has a value, else 0 (D3-SPO-011). */
  readonly barPercent: number;
  /** What the signal looked like at the last look (D3-SPO-005 to D3-SPO-008). */
  readonly signal: Spo2Look;
  /** The history of the pleth row: whether it showed its trace (D3-SPO-004 to D3-SPO-006). */
  readonly gate: Gate;
}

/** The channel at a switch-on: no probe seen (D3-SPO-005). */
export const FRESH_SPO2: Spo2Channel = {
  probeOnAt: undefined,
  samples: [],
  nextSampleAt: undefined,
  spo2: undefined,
  pr: undefined,
  spo2Since: undefined,
  prSince: undefined,
  barPercent: 0,
  signal: NO_SPO2_LOOK,
  gate: GATE_OFF,
};

/** The mean of a list of numbers, rounded; `undefined` for an empty list. */
function roundedMean(values: readonly number[]): number | undefined {
  return values.length === 0
    ? undefined
    : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** The displayed values: the mean over the samples of the averaging time, PR within its range (D3-SPO-003). */
function averaged(samples: readonly Spo2Sample[]): Pick<Spo2Channel, "spo2" | "pr"> {
  const pr = roundedMean(samples.flatMap((sample) => (sample.pr === undefined ? [] : [sample.pr])));
  return {
    spo2: roundedMean(samples.map((sample) => sample.spo2)),
    pr: pr !== undefined && pr >= PR_MIN_BPM && pr <= PR_MAX_BPM ? pr : undefined,
  };
}

/** The sample of the server values at a time: none without a pulse (D3-SPO-003, D3-SPO-006). */
function sampleOf(look: Spo2Look, nowMs: number): readonly Spo2Sample[] {
  return look.pulsePresent && look.spo2 !== null
    ? [{ at: nowMs, spo2: look.spo2, pr: look.hr ?? undefined }]
    : [];
}

/** Takes the 1 s sample that is due and averages (D3-SPO-003, D3-SPO-004, D3-SPO-006). */
function sampled(
  state: Spo2Channel,
  look: Spo2Look,
  settings: Spo2Settings,
  probeOnAt: number,
  nowMs: number,
): Spo2Channel {
  const due = state.nextSampleAt ?? probeOnAt;
  if (nowMs < due) {
    return state;
  }
  const averagingMs = averagingMsOf(settings.sensitivity);
  const samples = [...state.samples, ...sampleOf(look, nowMs)].filter(
    (kept) => kept.at > nowMs - averagingMs,
  );
  const shown = nowMs >= probeOnAt + averagingMs;
  const values = shown ? averaged(samples) : { spo2: undefined, pr: undefined };
  return {
    ...state,
    samples,
    nextSampleAt: due + (Math.floor((nowMs - due) / SPO2_SAMPLE_MS) + 1) * SPO2_SAMPLE_MS,
    ...values,
    spo2Since: values.spo2 === undefined ? undefined : (state.spo2Since ?? nowMs),
    prSince: values.pr === undefined ? undefined : (state.prSince ?? nowMs),
  };
}

/** The channel with the probe off: no values, an empty bar and the flat pleth (D3-SPO-005). */
function probeOff(state: Spo2Channel, look: Spo2Look, nowMs: number): Spo2Channel {
  return {
    ...FRESH_SPO2,
    signal: look,
    gate: withGate(state.gate, false, nowMs),
  };
}

/**
 * Whether the pleth shows its trace (D3-SPO-004 to D3-SPO-006): the probe has been on for 2 s and the
 * patient has a pulse.
 *
 * @param state - The channel.
 * @param nowMs - The time of the clock.
 * @returns `true` while the pleth row writes the pleth.
 */
export function plethRunning(state: Spo2Channel, nowMs: number): boolean {
  return (
    state.probeOnAt !== undefined &&
    nowMs >= state.probeOnAt + PLETH_START_MS &&
    state.signal.pulsePresent &&
    state.signal.spo2 !== null
  );
}

/**
 * Brings the channel up to date: the probe going on or off, the 1 s samples with their mean over the
 * averaging time of `Sensitivity`, the first values when that time has passed since the probe went
 * on, the empty bar without a value and the history of the pleth row (D3-SPO-003 to D3-SPO-006,
 * D3-SPO-011, D3-SPO-021).
 *
 * @param state - The channel.
 * @param look - What the patient gives.
 * @param settings - The SpO2 settings in force.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceSpo2(
  state: Spo2Channel,
  look: Spo2Look,
  settings: Spo2Settings,
  nowMs: number,
): Spo2Channel {
  if (!look.probeOn) {
    return probeOff(state, look, nowMs);
  }
  const probeOnAt = state.probeOnAt ?? nowMs;
  const started: Spo2Channel =
    state.probeOnAt === undefined
      ? { ...state, probeOnAt, samples: [], nextSampleAt: nowMs, signal: look }
      : { ...state, signal: look };
  const next = sampled(started, look, settings, probeOnAt, nowMs);
  const looked: Spo2Channel = { ...next, signal: look };
  return {
    ...looked,
    barPercent: looked.spo2 === undefined ? 0 : looked.barPercent,
    gate: withGate(looked.gate, plethRunning(looked, nowMs), nowMs),
  };
}

/**
 * A pleth pulse (D3-SPO-011, D3-SPO-012): the perfusion bar is redrawn from the perfusion index of
 * the patient; it stays empty while SpO2 has no value.
 *
 * @param state - The channel.
 * @param look - What the patient gives.
 * @returns The new channel.
 */
export function onPulse(state: Spo2Channel, look: Spo2Look): Spo2Channel {
  return {
    ...state,
    barPercent: state.spo2 === undefined ? 0 : (look.perfusionIndex ?? 0),
  };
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
  return Math.min(state.nextSampleAt ?? nowMs, ...(nowMs < pleth ? [pleth] : []));
}
