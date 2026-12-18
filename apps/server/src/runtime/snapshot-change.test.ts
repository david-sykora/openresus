import { describe, expect, it } from "vitest";

import { EcgPathologyPresetSchema, SessionTimeMsSchema } from "@openresus/protocol";

import { createRuntimeFixture } from "./fixtures.test-support.js";
import { hasDisplayChanged } from "./snapshot-change.js";

describe("hasDisplayChanged", () => {
  const { runtime } = createRuntimeFixture();
  const base = runtime.snapshot();

  it("ignores seq and the time of the evaluation", () => {
    expect(
      hasDisplayChanged(base, {
        ...base,
        seq: 9,
        sessionTimeMs: SessionTimeMsSchema.parse(base.sessionTimeMs + 500),
      }),
    ).toBe(false);
  });

  it("RP-05 reports a hemodynamic state that is set and one that is set back to unset", () => {
    const set = { ...base, hemodynamics: "stable" } as const;

    expect(hasDisplayChanged(base, set)).toBe(true);
    expect(hasDisplayChanged(set, base)).toBe(true);
    expect(hasDisplayChanged(set, { ...set, seq: 3 })).toBe(false);
  });

  it.each([
    ["a vital", { vitals: { ...base.vitals, hr: 99 } }],
    ["the rhythm", { rhythm: { ...base.rhythm, rateBpm: 81 } }],
    ["an attachment", { attachments: { ...base.attachments, pads: true } }],
    ["a flag", { flags: { ...base.flags, motion: true } }],
    ["the pacing response", { pacingResponse: { ...base.pacingResponse, captureThresholdMa: 99 } }],
    [
      "the ECG pathology",
      {
        ecgPathology: { ...base.ecgPathology, preset: EcgPathologyPresetSchema.parse("wellensA") },
      },
    ],
    [
      "the time of the last pathology change",
      { ecgPathology: { ...base.ecgPathology, sinceMs: SessionTimeMsSchema.parse(100) } },
    ],
    [
      "the previous pathology",
      {
        ecgPathology: {
          ...base.ecgPathology,
          previous: {
            ...base.ecgPathology.previous,
            preset: EcgPathologyPresetSchema.parse("wellensB"),
          },
        },
      },
    ],
    ["the breathing", { respiration: { ...base.respiration, seed: base.respiration.seed + 1 } }],
    ["the hemodynamic state", { hemodynamics: "unstable" as const }],
  ])("reports %s as a change", (_label, change) => {
    expect(hasDisplayChanged(base, { ...base, ...change })).toBe(true);
  });
});
