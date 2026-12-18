import { describe, expect, it } from "vitest";
import { z } from "zod";

import { SETUP_PROFILE_SCHEMAS, builtinSetupProfilesOf } from "@openresus/protocol";

import { findSetupForm } from "../../devices/registry.js";
import {
  acceptsNull,
  acceptsOff,
  decimalsOfStep,
  itemChoices,
  kindsOf,
  listBounds,
  numberBounds,
} from "./field-schema.js";

const SCHEMA = SETUP_PROFILE_SCHEMAS["monitor-l15"];
const C3_SCHEMA = SETUP_PROFILE_SCHEMAS["monitor-c3"];
const B8_SCHEMA = SETUP_PROFILE_SCHEMAS["monitor-b8"];
const FACTORY = builtinSetupProfilesOf("monitor-l15")[0]?.profile ?? {};

describe("field schema helpers", () => {
  it("reads the range of a number field from the schema", () => {
    expect(numberBounds(SCHEMA, "alarms.alarmVolume")).toEqual({ min: 1, max: 10, step: 1 });
    expect(numberBounds(SCHEMA, "pacing.ratePpm")).toEqual({ min: 40, max: 170, step: 1 });
    expect(numberBounds(SCHEMA, "pacing.currentMa")).toEqual({ min: 0, max: 200, step: 1 });
  });

  it("gives the safe integers for a field that is not a number or has no limits", () => {
    expect(numberBounds(SCHEMA, "general.deviceId")).toEqual({
      min: Number.MIN_SAFE_INTEGER,
      max: Number.MAX_SAFE_INTEGER,
      step: 1,
    });
    expect(numberBounds(z.strictObject({ n: z.number() }), "n").max).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("reads the closed choices of the items of an energy list with the schema helper", () => {
    expect(itemChoices(SCHEMA, "aed.energyProtocolJ")).toEqual([
      150, 175, 200, 225, 250, 275, 300, 325, 360,
    ]);
    expect(itemChoices(SCHEMA, "manual.energyProtocolJ")).toContain(2);
    expect(itemChoices(SCHEMA, "manual.energyProtocolJ")).toHaveLength(25);
    expect(itemChoices(SCHEMA, "events.eventKeys")).toEqual([]);
    expect(itemChoices(SCHEMA, "alarms.alarmVolume")).toEqual([]);
  });

  it("reads how many items a list holds", () => {
    expect(listBounds(SCHEMA, "aed.energyProtocolJ")).toEqual({ minItems: 3, maxItems: 3 });
    expect(listBounds(SCHEMA, "manual.energyProtocolJ").minItems).toBe(1);
    expect(listBounds(SCHEMA, "manual.energyProtocolJ").maxItems).toBeGreaterThan(1);
    expect(listBounds(SCHEMA, "transmission.sites")).toEqual({ minItems: 0, maxItems: 72 });
    expect(listBounds(SCHEMA, "alarms.alarmVolume").minItems).toBe(0);
  });

  it("finds out whether a field accepts null", () => {
    expect(acceptsNull(SCHEMA, FACTORY, "manual.energyProtocolJ")).toBe(true);
    expect(acceptsNull(SCHEMA, FACTORY, "transmission.defaultSite")).toBe(true);
    expect(acceptsNull(SCHEMA, FACTORY, "aed.passcode")).toBe(false);
    expect(acceptsNull(SCHEMA, FACTORY, "general.siteNumber")).toBe(false);
  });

  it("CC-10 reads the range and the step of a number that also accepts off from its number member", () => {
    expect(numberBounds(C3_SCHEMA, "alarms.hrLimitsPerMin.low")).toEqual({
      min: 25,
      max: 150,
      step: 5,
    });
    expect(numberBounds(C3_SCHEMA, "alarms.spo2LimitsPercent.low")).toEqual({
      min: 65,
      max: 98,
      step: 1,
    });
  });

  it("CC-10 reads the step of a stepped integer from the schema", () => {
    expect(numberBounds(C3_SCHEMA, "nibp.initialPressureAdultMmHg")).toEqual({
      min: 120,
      max: 280,
      step: 10,
    });
    expect(numberBounds(C3_SCHEMA, "metronome.adultCompressionRatePerMin")).toMatchObject({
      step: 5,
    });
  });

  it("CC-10 finds the fields that also accept off with schemaAt", () => {
    expect(acceptsOff(C3_SCHEMA, "alarms.hrLimitsPerMin.low")).toBe(true);
    expect(acceptsOff(C3_SCHEMA, "voice.volume")).toBe(true);
    expect(acceptsOff(C3_SCHEMA, "nibp.initialPressureAdultMmHg")).toBe(false);
    expect(acceptsOff(C3_SCHEMA, "access.manualDefibCode")).toBe(false);
    expect(acceptsOff(C3_SCHEMA, "missing.path")).toBe(false);
    expect(acceptsOff(SCHEMA, "alarms.alarmVolume")).toBe(false);
  });

  it("CC-10 reads the kinds of a battery from the schema of the model", () => {
    expect(kindsOf(C3_SCHEMA, "simulation.battery1")).toEqual(["charged", "absent"]);
    expect(kindsOf(SCHEMA, "simulation.battery1")).toEqual([
      "charged",
      "unrecognised",
      "faulty",
      "absent",
    ]);
    expect(kindsOf(C3_SCHEMA, "alarms.hrLimitsPerMin.low")).toEqual([]);
  });

  it("B8-SET-210 reads the decimal step of the temperature limits and keeps the whole steps of the other limits", () => {
    expect(numberBounds(B8_SCHEMA, "alarms.t1.high")).toEqual({ min: 25, max: 45, step: 0.1 });
    expect(numberBounds(B8_SCHEMA, "alarms.t1.low")).toEqual({ min: 25, max: 45, step: 0.1 });
    expect(numberBounds(B8_SCHEMA, "alarms.hr.low")).toEqual({ min: 30, max: 240, step: 5 });
    expect(numberBounds(B8_SCHEMA, "alarms.spo2.high")).toEqual({ min: 30, max: 100, step: 1 });
    expect(numberBounds(B8_SCHEMA, "alarms.rrCo2.low")).toEqual({ min: 1, max: 60, step: 1 });
    expect(acceptsOff(B8_SCHEMA, "alarms.t1.high")).toBe(true);
  });

  it("does not take a bounded number without a step for a stepped one", () => {
    const plain = z.strictObject({ value: z.number().min(0).max(10) });
    expect(numberBounds(plain, "value")).toEqual({ min: 0, max: 10, step: 1 });
    const narrow = z.strictObject({ value: z.number().min(0).max(0.005) });
    expect(numberBounds(narrow, "value").step).toBe(1);
  });

  it("finds a step of a quarter and of a hundredth from the schema", () => {
    const quarter = z.strictObject({
      value: z
        .number()
        .min(1)
        .max(3)
        .refine((value) => Number.isInteger((value - 1) * 4)),
    });
    expect(numberBounds(quarter, "value").step).toBe(0.25);
    const hundredth = z.strictObject({
      value: z
        .number()
        .min(0)
        .max(1)
        .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-9),
    });
    expect(numberBounds(hundredth, "value").step).toBe(0.01);
  });

  it("counts the digits a step shows", () => {
    expect(decimalsOfStep(1)).toBe(0);
    expect(decimalsOfStep(5)).toBe(0);
    expect(decimalsOfStep(0.1)).toBe(1);
    expect(decimalsOfStep(0.25)).toBe(2);
    expect(decimalsOfStep(0.01)).toBe(2);
  });

  it.each([
    ["monitor-l15", SCHEMA],
    ["monitor-c3", C3_SCHEMA],
  ] as const)(
    "decimal steps change no number field of %s: every step stays a whole number",
    (deviceId, schema) => {
      const form = findSetupForm(deviceId);
      const numbers = (form?.fields ?? []).filter((field) => field.control === "number");
      expect(numbers.length).toBeGreaterThan(3);
      for (const field of numbers) {
        const { step } = numberBounds(schema, field.path);
        expect(Number.isInteger(step), field.path).toBe(true);
      }
    },
  );
});
