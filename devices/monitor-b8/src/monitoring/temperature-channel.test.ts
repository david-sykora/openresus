import { describe, expect, it } from "vitest";

import {
  FRESH_TEMPERATURE,
  advanceTemperature,
  temperatureDeadline,
  temperatureMessage,
} from "./temperature-channel.js";

import type { TemperatureChannel, TemperatureInput } from "./temperature-channel.js";

function input(overrides: Partial<TemperatureInput> = {}): TemperatureInput {
  return { probeOn: true, temperatureC: 36.87, ...overrides };
}

function run(
  state: TemperatureChannel,
  fromMs: number,
  toMs: number,
  at: (ms: number) => TemperatureInput = () => input(),
): TemperatureChannel {
  let current = state;
  for (let ms = fromMs; ms <= toMs; ms += 500) {
    current = advanceTemperature(current, at(ms), ms);
  }
  return current;
}

describe("MonitorB8 temperature channel", () => {
  it("B8-TMP-002 the value appears at the first redraw after the probe is on, 1 s later, and not before", () => {
    const attached = advanceTemperature(FRESH_TEMPERATURE, input(), 0);
    expect(attached.value).toBeUndefined();
    expect(advanceTemperature(attached, input(), 999).value).toBeUndefined();
    expect(advanceTemperature(attached, input(), 1000).value).toBe(36.87);
  });

  it("B8-TMP-002 the value is redrawn once per second: a look between two redraws shows the old value", () => {
    const state = run(FRESH_TEMPERATURE, 0, 1000);
    expect(state.value).toBe(36.87);
    const between = advanceTemperature(state, input({ temperatureC: 38 }), 1500);
    expect(between.value).toBe(36.87);
    expect(advanceTemperature(between, input({ temperatureC: 38 }), 2000).value).toBe(38);
  });

  it("B8-TMP-003 a probe that was not on since switch-on gives no value and no message", () => {
    const state = run(FRESH_TEMPERATURE, 0, 5000, () => input({ probeOn: false }));
    expect(state.value).toBeUndefined();
    expect(temperatureMessage(state)).toBeUndefined();
    expect(temperatureDeadline(state)).toBeUndefined();
  });

  it("B8-TMP-004 a probe taken off after a value was shown gives no value and No sensor detected in the same look", () => {
    const state = run(FRESH_TEMPERATURE, 0, 3000);
    const off = advanceTemperature(state, input({ probeOn: false }), 3100);
    expect(off.value).toBeUndefined();
    expect(temperatureMessage(off)).toBe("noTempSensor");
    const on = advanceTemperature(off, input(), 4000);
    expect(temperatureMessage(on)).toBeUndefined();
    expect(on.value).toBeUndefined();
    expect(advanceTemperature(on, input(), 5000).value).toBe(36.87);
  });

  it("B8-TMP-004 a probe taken off before a value was shown gives no message", () => {
    const state = advanceTemperature(FRESH_TEMPERATURE, input(), 0);
    expect(
      temperatureMessage(advanceTemperature(state, input({ probeOn: false }), 500)),
    ).toBeUndefined();
  });

  it("B8-TMP-002 the channel asks for the next redraw", () => {
    const state = advanceTemperature(FRESH_TEMPERATURE, input(), 200);
    expect(temperatureDeadline(state)).toBe(1200);
  });
});
