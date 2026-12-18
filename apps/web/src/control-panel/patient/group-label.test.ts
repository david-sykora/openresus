import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { groupLabel } from "./group-label.js";
import { RHYTHM_GROUP_ORDER } from "./rhythm-groups.js";

const { t } = createTranslator({ locale: "en", catalogues });

describe("group-label", () => {
  it("translates every rhythm group id", () => {
    expect(RHYTHM_GROUP_ORDER.map((group) => groupLabel(t, group))).toEqual([
      "Sinus",
      "Supraventricular",
      "Junctional",
      "Ventricular",
      "Ventricular fibrillation",
      "Conduction blocks",
      "Without output",
    ]);
  });
});
