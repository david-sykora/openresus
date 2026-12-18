import { describe, expect, it } from "vitest";

import { RhythmIdSchema } from "@openresus/protocol";
import type { RhythmSummary } from "@openresus/protocol";

import { hrFollowsRhythm } from "./vital-context.js";

const RHYTHMS: readonly RhythmSummary[] = [
  {
    id: RhythmIdSchema.parse("sinus"),
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  },
  {
    id: RhythmIdSchema.parse("vf-coarse"),
    labelKey: "physiology.rhythm.vfCoarse",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  },
  {
    id: RhythmIdSchema.parse("vf-fine"),
    labelKey: "physiology.rhythm.vfFine",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  },
  {
    id: RhythmIdSchema.parse("asystole"),
    labelKey: "physiology.rhythm.asystole",
    category: "nonPerfusing",
    defaultRateBpm: null,
    rateRange: null,
  },
];

describe("vital-context", () => {
  it("treats VF group and rhythms without a rate as by-rhythm HR", () => {
    expect(hrFollowsRhythm(RHYTHMS, "vf-coarse")).toBe(true);
    expect(hrFollowsRhythm(RHYTHMS, "vf-fine")).toBe(true);
    expect(hrFollowsRhythm(RHYTHMS, "asystole")).toBe(true);
    expect(hrFollowsRhythm(RHYTHMS, "sinus")).toBe(false);
    expect(hrFollowsRhythm(RHYTHMS, "missing")).toBe(false);
  });
});
