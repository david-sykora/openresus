import { describe, expect, it } from "vitest";

import { ECG_PATHOLOGY_PRESETS, STEMI_PRESETS } from "@openresus/protocol";

import { leadValue } from "../measure/beat-fixtures.test-support.js";
import {
  stDepressionPairs,
  stemiPairs,
  tInversionPairs,
} from "../measure/criteria.test-support.js";
import { PRESET_IDS } from "./layer-fixtures.test-support.js";
import { contextOf } from "./preset-context.test-support.js";
import { valuesOf } from "./preset-readings.test-support.js";

import type { TInversionInput } from "../measure/criteria.test-support.js";
import type { PresetContext } from "./preset-context.test-support.js";
import type { READING_LEADS } from "./preset-readings.test-support.js";

/**
 * The classifier of twelve-lead.md section 7 on the total signal at the default ST value:
 * the STEMI presets except `stemiPosterior` meet the STEMI criteria in the acute stage; the
 * posterior preset, the equivalents and the NSTE presets do not; each NSTE preset meets the ST
 * depression or the T inversion criterion.
 */

const STEMI_WITH_CRITERIA = STEMI_PRESETS.filter((id) => id !== "stemiPosterior");
const WITHOUT_STEMI_CRITERIA = PRESET_IDS.filter(
  (id) => !STEMI_WITH_CRITERIA.some((stemiId) => stemiId === id),
);
const NSTE_IDS = PRESET_IDS.filter((id) => {
  const { [id]: info } = ECG_PATHOLOGY_PRESETS;
  return info.group === "nste";
});

function stemi(context: PresetContext): ReturnType<typeof stemiPairs> {
  return stemiPairs(valuesOf(context.reading, (lead) => lead.stJMm));
}

function depression(context: PresetContext): ReturnType<typeof stDepressionPairs> {
  return stDepressionPairs({
    stJ: valuesOf(context.reading, (lead) => lead.stJMm),
    st80: valuesOf(context.reading, (lead) => lead.st80Mm),
  });
}

function inversion(context: PresetContext): ReturnType<typeof tInversionPairs> {
  return tInversionPairs({
    I: input(context, "I"),
    II: input(context, "II"),
    III: input(context, "III"),
    aVR: input(context, "aVR"),
    aVL: input(context, "aVL"),
    aVF: input(context, "aVF"),
    V1: input(context, "V1"),
    V2: input(context, "V2"),
    V3: input(context, "V3"),
    V4: input(context, "V4"),
    V5: input(context, "V5"),
    V6: input(context, "V6"),
  });
}

function input(context: PresetContext, lead: (typeof READING_LEADS)[number]): TInversionInput {
  const { tPeakMm, rMm, sMm } = leadValue(context.reading, lead);
  return { tPeakMm, rMm, sMm };
}

describe("classifier", () => {
  it.each(STEMI_WITH_CRITERIA)(
    "%s meets the STEMI criteria in the acute stage at the default ST value",
    (id) => {
      expect(stemi(contextOf(id, { stage: "acute" })).length).toBeGreaterThan(0);
    },
  );

  it.each(WITHOUT_STEMI_CRITERIA)(
    "%s does not meet the STEMI criteria at the default ST value",
    (id) => {
      expect(stemi(contextOf(id))).toEqual([]);
    },
  );

  it.each(NSTE_IDS)("%s meets the ST depression or the T inversion criterion", (id) => {
    const context = contextOf(id);

    expect(depression(context).length + inversion(context).length).toBeGreaterThan(0);
  });

  it("lists the seven STEMI presets with criteria, the posterior preset and the three groups of the rest", () => {
    expect(STEMI_WITH_CRITERIA).toHaveLength(7);
    expect(WITHOUT_STEMI_CRITERIA).toHaveLength(8);
    expect(NSTE_IDS).toEqual(["nsteLateral", "nsteInferior", "diffuseSubendocardial"]);
  });
});
