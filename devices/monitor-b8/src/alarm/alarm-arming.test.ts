import { describe, expect, it } from "vitest";

import { CO2_ARMING_MS } from "../monitoring/co2-channel.js";
import {
  advanceArming,
  armedOf,
  armingDeadline,
  ECG_ARMING_MS,
  FRESH_ARMING,
  SPO2_ARMING_MS,
} from "./alarm-arming.js";
import { alarmFactsOf } from "./alarm-facts.js";
import { sourceOf } from "./alarm-source.test-support.js";

import type { Arming } from "./alarm-arming.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { SourceParts } from "./alarm-source.test-support.js";

function factsOf(parts: SourceParts = {}, nowMs = 0): AlarmFacts {
  return alarmFactsOf(sourceOf(parts), nowMs);
}

const ECG_OFF: SourceParts = {
  patient: { attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } },
};
const NO_SPO2: SourceParts = { spo2: { values: { spo2: undefined, pr: undefined } } };

/** The arming after the given facts at the given times, from a fresh start. */
function armingAfter(steps: readonly (readonly [number, SourceParts])[]): Arming {
  return steps.reduce(
    (arming, [nowMs, parts]) => advanceArming(arming, factsOf(parts, nowMs), nowMs),
    FRESH_ARMING,
  );
}

describe("MonitorB8 arming of the alarms", () => {
  it("B8-ALM-005 every arming criterion starts unmet", () => {
    expect(FRESH_ARMING).toEqual({
      ecgValidSince: undefined,
      ecgSeenValid: false,
      spo2ShownSince: undefined,
    });
    const armed = armedOf(FRESH_ARMING, factsOf({ nibp: { started: false } }, 0), 0);
    expect(armed.hr).toBe(false);
    expect(armed.spo2).toBe(false);
    expect(armed.nibp).toBe(false);
  });

  it("B8-ALM-050 the HR alarms arm after 30 s of continuously valid ECG (boundary 29.999 s / 30 s)", () => {
    const arming = armingAfter([[1000, {}]]);
    expect(ECG_ARMING_MS).toBe(30_000);
    expect(arming.ecgValidSince).toBe(1000);
    expect(armedOf(arming, factsOf(), 30_999).hr).toBe(false);
    expect(armedOf(arming, factsOf(), 31_000).hr).toBe(true);
  });

  it("B8-ALM-050 the HR alarms disarm when the ECG becomes invalid and need 30 s of valid ECG again", () => {
    const arming = armingAfter([
      [0, {}],
      [40_000, {}],
      [41_000, ECG_OFF],
    ]);
    expect(arming.ecgValidSince).toBeUndefined();
    expect(armedOf(arming, factsOf(ECG_OFF), 41_000).hr).toBe(false);
    const back = advanceArming(arming, factsOf({}, 50_000), 50_000);
    expect(back.ecgValidSince).toBe(50_000);
    expect(armedOf(back, factsOf(), 79_999).hr).toBe(false);
    expect(armedOf(back, factsOf(), 80_000).hr).toBe(true);
  });

  it("B8-ALM-070 OQ-1262 the ECG having been valid is remembered when it becomes invalid", () => {
    const arming = armingAfter([
      [0, {}],
      [1000, ECG_OFF],
    ]);
    expect(arming.ecgSeenValid).toBe(true);
    expect(armingAfter([[0, ECG_OFF]]).ecgSeenValid).toBe(false);
  });

  it("B8-ALM-051 OQ-1458 the SpO2 alarms arm after 60 s of displayed SpO2 values (boundary 59.999 s / 60 s)", () => {
    const arming = armingAfter([[2000, {}]]);
    expect(SPO2_ARMING_MS).toBe(60_000);
    expect(armedOf(arming, factsOf(), 61_999).spo2).toBe(false);
    expect(armedOf(arming, factsOf(), 62_000).spo2).toBe(true);
  });

  it("B8-ALM-051 OQ-1458 the SpO2 alarms disarm when the values stop and need 60 s again", () => {
    const arming = armingAfter([
      [0, {}],
      [70_000, {}],
      [71_000, NO_SPO2],
    ]);
    expect(arming.spo2ShownSince).toBeUndefined();
    expect(armedOf(arming, factsOf(NO_SPO2), 71_000).spo2).toBe(false);
    const back = advanceArming(arming, factsOf({}, 80_000), 80_000);
    expect(armedOf(back, factsOf(), 139_999).spo2).toBe(false);
    expect(armedOf(back, factsOf(), 140_000).spo2).toBe(true);
  });

  it("B8-ALM-052 the NIBP alarms arm once a measurement has been started since switch-on", () => {
    const fresh = FRESH_ARMING;
    expect(armedOf(fresh, factsOf({ nibp: { started: false } }), 0).nibp).toBe(false);
    expect(armedOf(fresh, factsOf({ nibp: { started: true } }), 0).nibp).toBe(true);
  });

  it("B8-ALM-053 B8-ALM-074 the T1 alarms arm as soon as a temperature is displayed and disarm when the probe is off", () => {
    expect(armedOf(FRESH_ARMING, factsOf(), 0).t1).toBe(true);
    const off = { temperature: { value: undefined, probeOnAt: undefined } };
    expect(armedOf(FRESH_ARMING, factsOf(off), 0).t1).toBe(false);
  });

  it("B8-ALM-054 OQ-1260 the CO2 alarms are armed as the CO2 channel says: 60 s after the first RR of 3 /min", () => {
    const parts = (armingFrom: number | undefined): SourceParts => ({ co2: { armingFrom } });
    const at = 100_000;
    expect(armedOf(FRESH_ARMING, factsOf(parts(at - CO2_ARMING_MS), at), at).co2).toBe(true);
    expect(armedOf(FRESH_ARMING, factsOf(parts(at - CO2_ARMING_MS + 1), at), at).co2).toBe(false);
    expect(armedOf(FRESH_ARMING, factsOf(parts(undefined), at), at).co2).toBe(false);
  });

  it("B8-ALM-054 the CO2 alarms are disarmed while the sampling line is off", () => {
    const at = 100_000;
    const off = { co2: { armingFrom: 0, lineOnAt: undefined } };
    expect(armedOf(FRESH_ARMING, factsOf(off, at), at).co2).toBe(false);
  });

  it("B8-ALM-050 B8-ALM-051 the arming asks to be looked at when its next criterion is met", () => {
    const arming = armingAfter([[1000, {}]]);
    expect(armingDeadline(arming, 1000)).toBe(31_000);
    expect(armingDeadline(arming, 31_000)).toBe(61_000);
    expect(armingDeadline(arming, 61_000)).toBeUndefined();
    expect(armingDeadline(FRESH_ARMING, 0)).toBeUndefined();
  });
});
