import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { missingActionsOf, missingText, missingWordsOf } from "./scenario-availability.js";

const ALS = { deviceActions: ["analysisStarted", "defibrillate", "twelveLeadAcquired"] } as const;

describe("scenario-availability (NT-13, NT-14, MP-05)", () => {
  it("MP-05 finds nothing missing while no monitor is connected", () => {
    expect(missingActionsOf(ALS, [])).toEqual([]);
  });

  it("NT-13 finds nothing missing for a model with therapy", () => {
    expect(missingActionsOf(ALS, ["monitor-l15"])).toEqual([]);
    expect(missingActionsOf(ALS, ["monitor-c3"])).toEqual([]);
  });

  it("NT-13 finds what a model without therapy lacks, in the order of the scenario, and keeps the 12-lead record", () => {
    expect(missingActionsOf(ALS, ["monitor-b8"])).toEqual(["analysisStarted", "defibrillate"]);
    expect(missingActionsOf({ deviceActions: ["twelveLeadAcquired"] }, ["monitor-b8"])).toEqual([]);
    expect(missingActionsOf({ deviceActions: [] }, ["monitor-b8"])).toEqual([]);
  });

  it("MP-05 two connected monitors of which only one can run a scenario: the scenario is available", () => {
    expect(missingActionsOf(ALS, ["monitor-b8", "monitor-l15"])).toEqual([]);
    expect(missingActionsOf(ALS, ["monitor-l15", "monitor-b8"])).toEqual([]);
  });

  it("MP-05 an action is missing only when no connected monitor can send it", () => {
    expect(missingActionsOf(ALS, ["monitor-b8", "monitor-b8"])).toEqual([
      "analysisStarted",
      "defibrillate",
    ]);
  });

  it("NT-14 puts the words in the order shock, sync, pacing, analysis, 12-lead without a repeat", () => {
    expect(
      missingWordsOf([
        "twelveLeadAcquired",
        "analysisStarted",
        "pacingChanged",
        "defibrillate",
        "syncChanged",
        "defibrillate",
      ]),
    ).toEqual(["shock", "sync", "pacing", "analysis", "twelveLead"]);
  });

  it("NT-14 gives no word to an action no scenario waits for", () => {
    expect(missingWordsOf(["nibpMeasured", "powerChanged"])).toEqual([]);
  });

  it.each([
    [
      "en",
      "defibrillation, synchronised cardioversion, pacing, AED rhythm analysis, a 12-lead ECG",
    ],
    [
      "cs",
      "defibrilaci, synchronizovanou kardioverzi, stimulaci, analýzu rytmu AED, 12svodové EKG",
    ],
    [
      "uk",
      "дефібриляції, синхронізованої кардіоверсії, кардіостимуляції, аналізу ритму AED, ЕКГ у 12 відведеннях",
    ],
  ] as const)("NT-13 joins the five words with a comma in %s", (locale, text) => {
    const { t } = createTranslator({ locale, catalogues });

    expect(
      missingText(t, [
        "twelveLeadAcquired",
        "analysisStarted",
        "pacingChanged",
        "syncChanged",
        "defibrillate",
      ]),
    ).toBe(text);
  });
});
