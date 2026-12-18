import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { PatientSnapshot } from "@openresus/protocol";

import { freshMonitoring } from "./channel-state.js";
import { onCo2LineOff, onCo2LineOn, onCo2Ready, onCo2Update, startCo2 } from "./co2-channel.js";
import { patientWith } from "./fixtures.test-support.js";

import type { Co2Channel } from "./channel-state.js";

const FRESH: Co2Channel = freshMonitoring(monitorC3FactoryProfile).co2;

function onAirway(vitals: Partial<PatientSnapshot["vitals"]> = {}): PatientSnapshot {
  return patientWith({ attachments: { co2Line: true }, vitals });
}

function ready(): Co2Channel {
  return onCo2Ready(onCo2LineOn(FRESH).state).state;
}

describe("the CO2 sensor", () => {
  it("C3-CO2-001 starts without a sensor: `No Sensor` stays until the sensor was on", () => {
    expect(FRESH.phase).toBe("noSensor");
    expect(startCo2(FRESH, { patient: patientWith() }).state.phase).toBe("noSensor");
    expect(startCo2(FRESH, { patient: undefined }).state.phase).toBe("noSensor");
  });

  it("C3-CO2-002 CO01 starts the ready time of 5 s when the sensor is put on", () => {
    const result = onCo2LineOn(FRESH);
    expect(result.state).toMatchObject({ phase: "starting", value: undefined });
    expect(result.effects).toEqual([{ kind: "timer", name: "co2Ready", delayMs: 5000 }]);
  });

  it("C3-CO2-002 starts the ready time at switch-on when the sensor is already on the airway", () => {
    expect(startCo2(FRESH, { patient: onAirway() }).state.phase).toBe("starting");
  });

  it("C3-CO2-002 CO02 is ready 5 s after the sensor was put on and starts the 10 s update", () => {
    const result = onCo2Ready(onCo2LineOn(FRESH).state);
    expect(result.state).toMatchObject({ phase: "measuring", seen: true, value: undefined });
    expect(result.effects).toEqual([{ kind: "timer", name: "co2Update", delayMs: 10_000 }]);
    expect(onCo2Ready(FRESH).effects).toEqual([]);
  });

  it("C3-CO2-009 CO04 shows `No Sensor` again when the sensor comes off before it was ready", () => {
    const starting = onCo2LineOn(FRESH).state;
    const result = onCo2LineOff(starting);
    expect(result.state.phase).toBe("noSensor");
    expect(result.effects.some((effect) => effect.kind === "message")).toBe(false);
  });

  it("C3-CO2-009 CO03 shows `CO2 sensor loose` and the bars when the sensor comes off after it was ready", () => {
    const result = onCo2LineOff(ready());
    expect(result.state).toMatchObject({ phase: "loose", value: undefined, seen: true });
    expect(result.effects).toContainEqual({ kind: "message", add: true, key: "co2SensorLoose" });
  });

  it("C3-CO2-009 CO05 removes `CO2 sensor loose` and starts again when the sensor is put back on", () => {
    const loose = onCo2LineOff(ready()).state;
    const result = onCo2LineOn(loose);
    expect(result.state.phase).toBe("starting");
    expect(result.effects).toContainEqual({ kind: "message", add: false, key: "co2SensorLoose" });
    expect(result.effects).toContainEqual({ kind: "timer", name: "co2Ready", delayMs: 5000 });
  });

  it("C3-CO2-009 ignores a sensor that comes off while none was on or that is put on while one is", () => {
    expect(onCo2LineOff(FRESH).effects).toEqual([]);
    expect(onCo2LineOn(ready()).effects).toEqual([]);
    expect(onCo2LineOff(onCo2LineOff(ready()).state).effects).toEqual([]);
  });
});

describe("the CO2 value", () => {
  it("C3-CO2-003 CO06 shows the server etco2 at the end of an exhalation and restarts the 10 s", () => {
    const result = onCo2Update(ready(), { patient: onAirway({ etco2: 41.4 }) });
    expect(result.state.value).toBe(41);
    expect(result.effects).toEqual([{ kind: "timer", name: "co2Update", delayMs: 10_000 }]);
  });

  it("C3-CO2-003 shows the bars outside 1 to 100 mmHg", () => {
    expect(onCo2Update(ready(), { patient: onAirway({ etco2: 0 }) }).state.value).toBeUndefined();
    expect(
      onCo2Update(ready(), { patient: onAirway({ etco2: null }) }).state.value,
    ).toBeUndefined();
    expect(onCo2Update(ready(), { patient: onAirway({ etco2: 100 }) }).state.value).toBe(100);
  });

  it("C3-CO2-002 shows no value while the sensor starts or after it came off", () => {
    const starting = onCo2LineOn(FRESH).state;
    expect(onCo2Update(starting, { patient: onAirway() })).toEqual({
      state: starting,
      effects: [],
    });
    const loose = onCo2LineOff(ready()).state;
    expect(onCo2Update(loose, { patient: onAirway() }).state.value).toBeUndefined();
    expect(onCo2Update(ready(), { patient: undefined }).effects).toEqual([]);
  });
});
