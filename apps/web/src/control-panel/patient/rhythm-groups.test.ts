import { describe, expect, it } from "vitest";

import { RhythmIdSchema, RhythmSummarySchema } from "@openresus/protocol";
import type { RhythmSummary } from "@openresus/protocol";

import { assertEveryRhythmGrouped, groupRhythms, quickRhythmsOf } from "./rhythm-groups.js";

/** Optional rate range of a catalogue fixture. */
interface RateRangeFixture {
  readonly minBpm: number;
  readonly maxBpm: number;
}

const DEFAULT_RANGE: RateRangeFixture = { minBpm: 60, maxBpm: 100 };

function labelKeyOf(id: string): string {
  switch (id) {
    case "sinus":
      return "physiology.rhythm.sinus";
    case "asystole":
      return "physiology.rhythm.asystole";
    case "paced":
      return "physiology.rhythm.paced";
    case "vf-coarse":
      return "physiology.rhythm.vfCoarse";
    case "bundle-branch-block":
      return "physiology.rhythm.bundleBranchBlock";
    case "right-bundle-branch-block":
      return "physiology.rhythm.rightBundleBranchBlock";
    case "av-block-1":
      return "physiology.rhythm.avBlock1";
    default:
      throw new Error(`No label for ${id}`);
  }
}

function rhythm(
  id: string,
  category: "perfusing" | "nonPerfusing" = "perfusing",
  rateRange: RateRangeFixture | null = DEFAULT_RANGE,
): RhythmSummary {
  return RhythmSummarySchema.parse({
    id,
    labelKey: labelKeyOf(id),
    category,
    defaultRateBpm: rateRange === null ? null : 80,
    rateRange,
  });
}

describe("rhythm-groups", () => {
  it("omits a quick rhythm id that is missing from the catalogue", () => {
    const catalogue = [rhythm("sinus"), rhythm("asystole", "nonPerfusing", null)];
    expect(quickRhythmsOf(catalogue).map((item) => item.id)).toEqual([
      RhythmIdSchema.parse("sinus"),
      RhythmIdSchema.parse("asystole"),
    ]);
  });

  it("fails when a catalogue rhythm has no group", () => {
    const orphan = rhythm("paced");
    expect(() => {
      assertEveryRhythmGrouped([orphan]);
    }).toThrow(/paced/);
  });

  it("puts both bundle-branch blocks, left before right, first in the group of the conduction blocks", () => {
    const catalogue = [
      rhythm("sinus"),
      rhythm("bundle-branch-block"),
      rhythm("right-bundle-branch-block"),
      rhythm("av-block-1"),
    ];
    assertEveryRhythmGrouped(catalogue);

    const blocks = groupRhythms(catalogue).filter((item) => item.group === "conductionBlocks");

    expect(blocks.map((item) => item.rhythm.id)).toEqual([
      RhythmIdSchema.parse("bundle-branch-block"),
      RhythmIdSchema.parse("right-bundle-branch-block"),
      RhythmIdSchema.parse("av-block-1"),
    ]);
  });

  it("groups the rhythms", () => {
    const catalogue = [
      rhythm("sinus"),
      rhythm("vf-coarse", "nonPerfusing", null),
      rhythm("asystole", "nonPerfusing", null),
    ];
    assertEveryRhythmGrouped(catalogue);
    const grouped = groupRhythms(catalogue);
    expect(grouped.map((item) => item.group)).toEqual([
      "sinus",
      "ventricularFibrillation",
      "withoutOutput",
    ]);
  });
});
