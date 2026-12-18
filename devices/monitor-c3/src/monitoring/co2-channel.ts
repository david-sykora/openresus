import type { PatientSnapshot } from "@openresus/protocol";

import {
  addMessageEffect,
  removeMessageEffect,
  startTimerEffect,
  stopTimerEffect,
} from "./channel-effects.js";
import { CO2_READY_MS, CO2_UPDATE_MS, co2FieldValue } from "./co2.js";

import type { ChannelStep } from "./channel-effects.js";
import type { Co2Channel } from "./channel-state.js";

/** What the CO2 channel looks at besides its own state. */
export interface Co2Input {
  readonly patient: PatientSnapshot | undefined;
}

/** The result of a step of the CO2 channel. */
export type Co2Step = ChannelStep<Co2Channel>;

function starting(state: Co2Channel): Co2Step {
  return {
    state: { ...state, phase: "starting", value: undefined },
    effects: [startTimerEffect("co2Ready", CO2_READY_MS)],
  };
}

/**
 * Switch-on: a sensor that is on the airway starts when monitoring starts (C3-CO2-002).
 *
 * @param state - The channel at its fresh state.
 * @param input - The patient.
 * @returns The new state and its effects.
 */
export function startCo2(state: Co2Channel, input: Co2Input): Co2Step {
  return input.patient?.attachments.co2Line === true ? starting(state) : { state, effects: [] };
}

/**
 * The sensor is put on (CO01, CO05): the texts `No Sensor` go, the field shows the bars, the
 * capnogram is the flat zero line and the sensor is ready 5 s later (C3-CO2-002). After a loss
 * `CO2 sensor loose` goes.
 *
 * @param state - The channel.
 * @returns The new state and its effects.
 */
export function onCo2LineOn(state: Co2Channel): Co2Step {
  if (state.phase !== "noSensor" && state.phase !== "loose") {
    return { state, effects: [] };
  }
  const step = starting(state);
  return state.phase === "loose"
    ? { state: step.state, effects: [removeMessageEffect("co2SensorLoose"), ...step.effects] }
    : step;
}

/**
 * The sensor comes off (CO03, CO04): after it was ready `CO2 sensor loose` shows; before that
 * `No Sensor` is back (C3-CO2-001, C3-CO2-009, OQ-611).
 *
 * @param state - The channel.
 * @returns The new state and its effects.
 */
export function onCo2LineOff(state: Co2Channel): Co2Step {
  if (state.phase !== "starting" && state.phase !== "measuring") {
    return { state, effects: [] };
  }
  const stopped = [stopTimerEffect("co2Ready"), stopTimerEffect("co2Update")];
  return state.seen
    ? {
        state: { ...state, phase: "loose", value: undefined },
        effects: [...stopped, addMessageEffect("co2SensorLoose")],
      }
    : { state: { ...state, phase: "noSensor", value: undefined }, effects: stopped };
}

/**
 * The sensor is ready 5 s after it was put on (CO02): the capnogram follows the server; the value
 * comes at the end of the first exhalation or after 10 s.
 *
 * @param state - The channel.
 * @returns The new state and its effects.
 */
export function onCo2Ready(state: Co2Channel): Co2Step {
  return state.phase === "starting"
    ? {
        state: { ...state, phase: "measuring", seen: true },
        effects: [startTimerEffect("co2Update", CO2_UPDATE_MS)],
      }
    : { state, effects: [] };
}

/**
 * The value follows the server `etco2` at the end of each exhalation and at least every 10 s;
 * outside 1 to 100 mmHg the field shows the bars (CO06, C3-CO2-003).
 *
 * @param state - The channel.
 * @param input - The patient.
 * @returns The new state and its effects.
 */
export function onCo2Update(state: Co2Channel, input: Co2Input): Co2Step {
  if (state.phase !== "measuring" || input.patient === undefined) {
    return { state, effects: [] };
  }
  return {
    state: { ...state, value: co2FieldValue(input.patient.vitals.etco2) },
    effects: [startTimerEffect("co2Update", CO2_UPDATE_MS)],
  };
}
