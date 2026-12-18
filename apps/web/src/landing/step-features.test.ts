import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { stepFeatures } from "./step-features.js";

import type { StepId } from "./step-features.js";

const STEPS: readonly StepId[] = ["create", "connect", "run", "debrief"];

describe("stepFeatures", () => {
  it("LL-23 has 3, 4, 9 and 4 features in the four steps", () => {
    const { t } = createTranslator({ locale: "en", catalogues });
    expect(STEPS.map((step) => stepFeatures(t, step).length)).toEqual([3, 4, 9, 4]);
  });

  it("LL-23 has the same number of non-empty features in Czech", () => {
    const en = createTranslator({ locale: "en", catalogues });
    const cs = createTranslator({ locale: "cs", catalogues });
    for (const step of STEPS) {
      const czech = stepFeatures(cs.t, step);
      expect(czech).toHaveLength(stepFeatures(en.t, step).length);
      expect(czech.every((text) => text.length > 0)).toBe(true);
    }
    expect(stepFeatures(cs.t, "run").slice(0, 2)).toEqual(["EKG", "NIBP"]);
  });
});
