import type { MessageKey } from "../messages/message-catalogue.js";

/** The temperature is redrawn once per second (B8-TMP-002). */
export const TEMPERATURE_REDRAW_MS = 1000;

/** The temperature channel (04, "Temperature"). */
export interface TemperatureChannel {
  /** When the probe was put on; `undefined` while it is off (B8-TMP-003). */
  readonly probeOnAt: number | undefined;
  /** A value was shown since switch-on: a probe taken off gives `No sensor detected` (B8-TMP-004). */
  readonly seen: boolean;
  /** When the next redraw is due, on the grid of the probe-on time. */
  readonly nextRedrawAt: number | undefined;
  /** The temperature in degrees Celsius at the last redraw; `undefined` for none. */
  readonly value: number | undefined;
}

/** What the channel reads from the patient. */
export interface TemperatureInput {
  readonly probeOn: boolean;
  readonly temperatureC: number;
}

/** The channel at a switch-on: no probe seen (B8-TMP-003). */
export const FRESH_TEMPERATURE: TemperatureChannel = {
  probeOnAt: undefined,
  seen: false,
  nextRedrawAt: undefined,
  value: undefined,
};

/**
 * Brings the channel up to date: the probe going on or off and the redraw once per second; the
 * value appears at the first redraw after the probe is on (B8-TMP-002 to B8-TMP-004).
 *
 * @param state - The channel.
 * @param input - The probe and the server temperature.
 * @param nowMs - The time of the clock.
 * @returns The new channel.
 */
export function advanceTemperature(
  state: TemperatureChannel,
  input: TemperatureInput,
  nowMs: number,
): TemperatureChannel {
  if (!input.probeOn) {
    return state.probeOnAt === undefined
      ? state
      : { ...state, probeOnAt: undefined, nextRedrawAt: undefined, value: undefined };
  }
  const attached: TemperatureChannel =
    state.probeOnAt === undefined
      ? { ...state, probeOnAt: nowMs, nextRedrawAt: nowMs + TEMPERATURE_REDRAW_MS }
      : state;
  const due = attached.nextRedrawAt ?? nowMs;
  if (nowMs < due) {
    return attached;
  }
  const steps = Math.floor((nowMs - due) / TEMPERATURE_REDRAW_MS) + 1;
  return {
    ...attached,
    value: input.temperatureC,
    seen: true,
    nextRedrawAt: due + steps * TEMPERATURE_REDRAW_MS,
  };
}

/**
 * The window message of the temperature window (B8-TMP-004).
 *
 * @param state - The channel.
 * @returns `No sensor detected` after a probe that showed a value was taken off.
 */
export function temperatureMessage(state: TemperatureChannel): MessageKey | undefined {
  return state.probeOnAt === undefined && state.seen ? "noTempSensor" : undefined;
}

/**
 * The next time the channel changes by itself: the next redraw.
 *
 * @param state - The channel.
 * @returns A time in milliseconds, or `undefined` while no probe is on.
 */
export function temperatureDeadline(state: TemperatureChannel): number | undefined {
  return state.probeOnAt === undefined ? undefined : state.nextRedrawAt;
}
