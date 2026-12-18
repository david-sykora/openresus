import { describe, expect, it } from "vitest";

import type { EcgLeads } from "@openresus/protocol";

import { alarmFactsOf, ecgValidForAlarms } from "./alarm-facts.js";
import { alarmSettings, sourceOf } from "./alarm-source.test-support.js";

function leads(set: EcgLeads["set"], off: EcgLeads["off"] = []): EcgLeads {
  return { set, off };
}

describe("MonitorB8 ECG validity for the alarms", () => {
  it.each([
    ["no cable", leads("none"), false],
    ["3-wire cable, everything on", leads("limb3"), true],
    ["3-wire cable, RA off", leads("limb3", ["RA"]), false],
    ["3-wire cable, LA off", leads("limb3", ["LA"]), false],
    ["3-wire cable, LL off", leads("limb3", ["LL"]), false],
    ["5-wire cable, RL off", leads("limb5", ["RL"]), false],
    ["5-wire cable, the chest electrode off", leads("limb5", ["V"]), true],
    ["12-lead cable, RL off", leads("twelveLead", ["RL"]), false],
    ["12-lead cable, a chest electrode off", leads("twelveLead", ["V3"]), true],
    ["12-lead cable, everything on", leads("twelveLead"), true],
  ] as const)(
    "B8-ALM-050 B8-ALM-070 OQ-1243 OQ-1457 %s: the ECG is valid for the alarms: %s",
    (_name, cable, expected) => {
      expect(ecgValidForAlarms(cable)).toBe(expected);
    },
  );
});

describe("MonitorB8 alarm facts", () => {
  it("B8-ALM-002 B8-ALM-003 the facts are the values as 04 displays them, read from the channels", () => {
    const facts = alarmFactsOf(sourceOf(), 100_000);
    expect(facts).toMatchObject({
      hr: 80,
      spo2: 97,
      pr: 80,
      etco2: 38,
      rr: 14,
      t1: 36.8,
      nibp: { systolic: 120, diastolic: 80, mean: 93 },
      ecgValid: true,
      spo2ProbeOn: true,
      co2LineOn: true,
      rhythm: "none",
    });
  });

  it("B8-ALM-003 a value that 04 does not display is no value: none, or outside the display range", () => {
    const none = alarmFactsOf(
      sourceOf({
        ecg: { hr: undefined },
        spo2: { values: { spo2: undefined, pr: undefined } },
        co2: { values: { etco2: undefined, fi: undefined, rr: undefined } },
        temperature: { value: undefined },
        nibp: { dashes: true },
      }),
      100_000,
    );
    expect([none.hr, none.spo2, none.pr, none.etco2, none.rr, none.t1, none.nibp]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    const outside = alarmFactsOf(
      sourceOf({ ecg: { hr: 301 }, spo2: { values: { spo2: 101, pr: 301 } } }),
      100_000,
    );
    expect([outside.hr, outside.spo2, outside.pr]).toEqual([undefined, undefined, undefined]);
    const edges = alarmFactsOf(
      sourceOf({ ecg: { hr: 300 }, spo2: { values: { spo2: 100, pr: 0 } } }),
      100_000,
    );
    expect([edges.hr, edges.spo2, edges.pr]).toEqual([300, 100, 0]);
  });

  it("B8-SET-210 OQ-1464 the temperature is compared as the window shows it, to one decimal, half up", () => {
    const at = (value: number): number | undefined =>
      alarmFactsOf(sourceOf({ temperature: { value } }), 100_000).t1;
    expect(at(38.95)).toBe(39);
    expect(at(38.94)).toBe(38.9);
    expect(at(36.05)).toBe(36.1);
  });

  it("B8-ALM-003 a temperature with `Measurement` off is not displayed", () => {
    const settings = {
      ...alarmSettings(),
      temperature: { measurement: false, label: "T1" as const },
    };
    expect(alarmFactsOf(sourceOf({ settings }), 100_000).t1).toBeUndefined();
  });

  it("B8-ALM-002 a patient who is not there has no cable, no probe, no line and no rhythm class", () => {
    const base = sourceOf();
    const facts = alarmFactsOf({ ...base, patient: undefined }, 100_000);
    expect([facts.ecgValid, facts.rhythm]).toEqual([false, "none"]);
  });

  it("B8-ALM-071 B8-ALM-072 B8-ALM-078 the probe, the sample line and the pulse come from the channels", () => {
    const facts = alarmFactsOf(
      sourceOf({
        spo2: { probeOnAt: undefined, seen: true },
        co2: { lineOnAt: undefined, seen: true },
      }),
      100_000,
    );
    expect([facts.spo2ProbeOn, facts.spo2Seen, facts.co2LineOn, facts.co2Seen]).toEqual([
      false,
      true,
      false,
      true,
    ]);
    const noPulse = alarmFactsOf(
      sourceOf({ spo2: { signal: { perfusionIndex: 0, motion: false, pulsePresent: false } } }),
      100_000,
    );
    expect(noPulse.spo2NoPulse).toBe(true);
  });
});
