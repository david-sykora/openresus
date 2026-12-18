import { describe, expect, it } from "vitest";

import { sinusPatient } from "./fixtures.test-support.js";
import { stepVitals } from "./vital-steps.js";
import { mapVitals } from "./vital-values.js";

import type { VitalTargets } from "./vital-values.js";

function targetsAt(overrides: Partial<Record<keyof VitalTargets, number>>): VitalTargets {
  const replacements = new Map<string, number>(Object.entries(overrides));
  return mapVitals(sinusPatient().vitals, (target, key) => ({
    ...target,
    to: replacements.get(key) ?? target.to,
  }));
}

describe("stepVitals", () => {
  it("adds a signed step to the value a vital is heading to", () => {
    expect(stepVitals(targetsAt({}), { hr: 5, systolic: -5 })).toEqual({
      hr: 85,
      systolic: 115,
    });
  });

  it("steps from the end value of a running transition, not from the current value", () => {
    const targets = mapVitals(sinusPatient().vitals, (target, key) =>
      key === "hr" ? { ...target, from: 80, to: 120, startMs: 0, durationMs: 10_000 } : target,
    );

    expect(stepVitals(targets, { hr: -5 })).toEqual({ hr: 115 });
  });

  it("leaves vitals without a step out of the result", () => {
    expect(stepVitals(targetsAt({}), {})).toEqual({});
  });

  it("keeps the result at the lower end of the range of the vital", () => {
    expect(stepVitals(targetsAt({ hr: 3 }), { hr: -5 })).toEqual({ hr: 0 });
    expect(stepVitals(targetsAt({ hr: 5 }), { hr: -5 })).toEqual({ hr: 0 });
    expect(stepVitals(targetsAt({ hr: 6 }), { hr: -5 })).toEqual({ hr: 1 });
  });

  it("keeps the result at the upper end of the range of the vital", () => {
    expect(stepVitals(targetsAt({ hr: 298 }), { hr: 5 })).toEqual({ hr: 300 });
    expect(stepVitals(targetsAt({ hr: 295 }), { hr: 5 })).toEqual({ hr: 300 });
    expect(stepVitals(targetsAt({ rr: 59 }), { rr: 2 })).toEqual({ rr: 60 });
  });

  it("keeps temperature inside its own range", () => {
    expect(stepVitals(targetsAt({ temperatureC: 21 }), { temperatureC: -5 })).toEqual({
      temperatureC: 20,
    });
    expect(stepVitals(targetsAt({ temperatureC: 44 }), { temperatureC: 5 })).toEqual({
      temperatureC: 45,
    });
  });
});
