import type { MonitorC3SetupProfile, PatientSnapshot } from "@openresus/protocol";

import {
  addMessageEffect,
  removeMessageEffect,
  startTimerEffect,
  stopTimerEffect,
} from "./channel-effects.js";
import { dynamicPitchOf } from "./qrs-tone.js";
import {
  SPO2_READY_MS,
  SPO2_SECOND_MS,
  averagedValues,
  averagingSecondsOf,
  isLowPerfusion,
  pulseBarShare,
  sampleOf,
  withSample,
} from "./spo2.js";

import type { Volume } from "../sound/gain.js";
import type { ChannelEffect, ChannelStep } from "./channel-effects.js";
import type { Spo2Channel, Spo2Phase } from "./channel-state.js";

/** What the SpO2 channel looks at besides its own state. */
export interface Spo2Input {
  readonly patient: PatientSnapshot | undefined;
  readonly setup: MonitorC3SetupProfile;
}

/** The result of a step of the SpO2 channel. */
export type Spo2Step = ChannelStep<Spo2Channel>;

const NO_VALUES = { spo2: undefined, pr: undefined } as const;

const STOP_TIMERS: readonly ChannelEffect[] = [
  stopTimerEffect("spo2Ready"),
  stopTimerEffect("spo2Second"),
];

/** The channel without a reading: no window, no values, an empty bar (SP01, SP04). */
function withoutReading(state: Spo2Channel, phase: Spo2Phase): Spo2Channel {
  return { ...state, phase, window: [], values: NO_VALUES, bar: 0 };
}

function startCalibrating(state: Spo2Channel): Spo2Step {
  return {
    state: withoutReading(state, "calibrating"),
    effects: [addMessageEffect("oxiCalibrating"), startTimerEffect("spo2Ready", SPO2_READY_MS)],
  };
}

/**
 * Switch-on: a sensor that is on the patient starts when monitoring starts (C3-SPO-004).
 *
 * @param state - The channel at its fresh state.
 * @param input - The patient and the setup.
 * @returns The new state and its effects.
 */
export function startSpo2(state: Spo2Channel, input: Spo2Input): Spo2Step {
  return input.patient?.attachments.spo2Probe === true
    ? startCalibrating(state)
    : { state, effects: [] };
}

/**
 * The sensor is put on (SP01, SP06): the hourglass shows, SpO2 and PR show the bars and
 * `Oxi: Calibrating` appears for 10 s.
 *
 * @param state - The channel.
 * @returns The new state and its effects.
 */
export function onSpo2ProbeOn(state: Spo2Channel): Spo2Step {
  if (state.phase !== "noSensor" && state.phase !== "loose") {
    return { state, effects: [] };
  }
  const step = startCalibrating(state);
  return state.phase === "loose"
    ? { state: step.state, effects: [removeMessageEffect("oxiSensorLoose"), ...step.effects] }
    : step;
}

/**
 * The sensor comes off (SP04, SP05): after a valid reading `Oxi sensor loose` shows, before one
 * nothing does (C3-SPO-009).
 *
 * @param state - The channel.
 * @returns The new state and its effects.
 */
export function onSpo2ProbeOff(state: Spo2Channel): Spo2Step {
  if (state.phase === "noSensor" || state.phase === "loose") {
    return { state, effects: [] };
  }
  const cleared: readonly ChannelEffect[] = [
    removeMessageEffect("oxiCalibrating"),
    removeMessageEffect("oxiLowPerfusion"),
    ...STOP_TIMERS,
  ];
  return state.seen
    ? {
        state: withoutReading(state, "loose"),
        effects: [...cleared, addMessageEffect("oxiSensorLoose")],
      }
    : { state: withoutReading(state, "noSensor"), effects: cleared };
}

/** SpO2 and PR from the window after one more second; the bar follows the perfusion index (SP12). */
function sampled(state: Spo2Channel, input: Spo2Input): Spo2Channel {
  const { patient } = input;
  if (patient === undefined) {
    return state;
  }
  const window = withSample(
    state.window,
    sampleOf(patient),
    averagingSecondsOf(input.setup.oximetry.averaging),
  );
  return {
    ...state,
    window,
    values: averagedValues(window),
    bar: state.phase === "noPulse" ? 0 : pulseBarShare(patient.vitals.perfusionIndex),
  };
}

/** The reading starts: measuring, or low perfusion at once; the first values show (SP02, SP10). */
function enterMeasuring(state: Spo2Channel, input: Spo2Input): Spo2Step {
  const low = input.patient !== undefined && isLowPerfusion(input.patient);
  const phase: Spo2Phase = low ? "lowPerfusion" : "measuring";
  return {
    state: sampled({ ...state, phase, seen: true }, input),
    effects: [
      removeMessageEffect("oxiCalibrating"),
      ...(low ? [addMessageEffect("oxiLowPerfusion")] : []),
      startTimerEffect("spo2Second", SPO2_SECOND_MS),
    ],
  };
}

/**
 * The oximeter is ready 10 s after the sensor was put on: with a pulse it measures, without one the
 * pleth stays flat and the values stay bars (SP02, SP03).
 *
 * @param state - The channel.
 * @param input - The patient and the setup.
 * @returns The new state and its effects.
 */
export function onSpo2Ready(state: Spo2Channel, input: Spo2Input): Spo2Step {
  if (state.phase !== "calibrating") {
    return { state, effects: [] };
  }
  return input.patient?.flags.pulsePresent === true
    ? enterMeasuring(state, input)
    : {
        state: { ...state, phase: "noPulse" },
        effects: [
          removeMessageEffect("oxiCalibrating"),
          startTimerEffect("spo2Second", SPO2_SECOND_MS),
        ],
      };
}

const unchanged = (state: Spo2Channel): Spo2Step => ({ state, effects: [] });

function fromMeasuring(state: Spo2Channel, pulse: boolean, low: boolean): Spo2Step {
  if (!pulse) {
    return { state: { ...state, phase: "noPulse", bar: 0 }, effects: [] };
  }
  return low
    ? { state: { ...state, phase: "lowPerfusion" }, effects: [addMessageEffect("oxiLowPerfusion")] }
    : unchanged(state);
}

function fromLowPerfusion(state: Spo2Channel, pulse: boolean, low: boolean): Spo2Step {
  if (pulse && low) {
    return unchanged(state);
  }
  return {
    state: pulse ? { ...state, phase: "measuring" } : { ...state, phase: "noPulse", bar: 0 },
    effects: [removeMessageEffect("oxiLowPerfusion")],
  };
}

/**
 * A new snapshot: low perfusion starts and ends below and above a perfusion index of 0.3 %, a lost
 * pulse gives the flat pleth, a returning pulse the values again (SP07 to SP10).
 *
 * @param state - The channel.
 * @param input - The patient and the setup.
 * @returns The new state and its effects.
 */
export function onSpo2Updated(state: Spo2Channel, input: Spo2Input): Spo2Step {
  const { patient } = input;
  if (patient === undefined) {
    return unchanged(state);
  }
  const pulse = patient.flags.pulsePresent;
  const low = isLowPerfusion(patient);
  switch (state.phase) {
    case "measuring":
      return fromMeasuring(state, pulse, low);
    case "lowPerfusion":
      return fromLowPerfusion(state, pulse, low);
    case "noPulse":
      return pulse ? enterMeasuring(state, input) : unchanged(state);
    case "noSensor":
    case "calibrating":
    case "loose":
      return unchanged(state);
  }
}

/**
 * One second passed: SpO2 and PR are redrawn from the window of the averaging time (SP12,
 * C3-SPO-002, C3-SPO-006).
 *
 * @param state - The channel.
 * @param input - The patient and the setup.
 * @returns The new state and its effects.
 */
export function onSpo2Second(state: Spo2Channel, input: Spo2Input): Spo2Step {
  if (state.phase !== "measuring" && state.phase !== "lowPerfusion" && state.phase !== "noPulse") {
    return { state, effects: [] };
  }
  return {
    state: sampled(state, input),
    effects: [startTimerEffect("spo2Second", SPO2_SECOND_MS)],
  };
}

/** What a pleth pulse needs to know besides the channel. */
export interface PulseInput extends Spo2Input {
  /** A valid ECG drives the HR: the pulse then has no heart symbol and no tone (SP11). */
  readonly ecgDrivesHr: boolean;
  readonly qrsVolume: Volume;
  readonly toneAllowed: boolean;
}

/**
 * A pleth pulse while no valid ECG drives the HR: the heart symbol in the SpO2 colour for 200 ms
 * and one pulse tone (SP11, C3-SPO-010, C3-ECG-022).
 *
 * @param state - The channel.
 * @param input - What the pulse needs.
 * @returns The effects; the state does not change.
 */
export function onPulseBeat(state: Spo2Channel, input: PulseInput): Spo2Step {
  const measuring = state.phase === "measuring" || state.phase === "lowPerfusion";
  if (!measuring || input.ecgDrivesHr) {
    return { state, effects: [] };
  }
  const spo2 = state.values.spo2;
  const pitchHz =
    input.setup.qrsPulseTone.dynamic && spo2 !== undefined ? dynamicPitchOf(spo2) : undefined;
  const tone: readonly ChannelEffect[] =
    input.qrsVolume === "off" || !input.toneAllowed
      ? []
      : [{ kind: "tone", ...(pitchHz === undefined ? {} : { pitchHz }) }];
  return { state, effects: [{ kind: "heart", symbol: "spo2" }, ...tone] };
}
