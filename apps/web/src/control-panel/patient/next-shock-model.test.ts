import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { PresetSummarySchema, RhythmSummarySchema, ShockOutcomeSchema } from "@openresus/protocol";

import {
  NO_OUTCOME_VALUE,
  nextShockGroups,
  outcomeOfValue,
  outcomeText,
  previewText,
  valueOfOutcome,
} from "./next-shock-model.js";

const SINUS = RhythmSummarySchema.parse({
  id: "sinus",
  labelKey: "physiology.rhythm.sinus",
  category: "perfusing",
  defaultRateBpm: 80,
  rateRange: { minBpm: 60, maxBpm: 100 },
});
const VF = RhythmSummarySchema.parse({
  id: "vf",
  labelKey: "physiology.rhythm.vf",
  category: "nonPerfusing",
  defaultRateBpm: 300,
  rateRange: { minBpm: 150, maxBpm: 300 },
});
const ASYSTOLE = RhythmSummarySchema.parse({
  id: "asystole",
  labelKey: "physiology.rhythm.asystole",
  category: "nonPerfusing",
  defaultRateBpm: null,
  rateRange: null,
});
const CATALOGUE = {
  rhythms: [ASYSTOLE, VF, SINUS],
  presets: ["normal", "rosc", "worsening", "improving"].map((id) =>
    PresetSummarySchema.parse({ id, labelKey: `physiology.preset.${id}` }),
  ),
};

const en = createTranslator({ locale: "en", catalogues }).t;
const cs = createTranslator({ locale: "cs", catalogues }).t;

describe("nextShockGroups", () => {
  it("SO-08 lists no change, the presets without worsening and improving, then the rhythm groups", () => {
    const groups = nextShockGroups(en, CATALOGUE);

    expect(groups.map((group) => group.label)).toEqual([
      undefined,
      "State presets",
      "Sinus",
      "Ventricular fibrillation",
      "Without output",
    ]);
    expect(groups.flatMap((group) => group.choices.map((choice) => choice.value))).toEqual([
      "none",
      "preset:normal",
      "preset:rosc",
      "rhythm:sinus",
      "rhythm:vf",
      "rhythm:asystole",
    ]);
  });

  it("SO-08 puts the default rate in the label of a rhythm and none for a rhythm without one", () => {
    const labels = nextShockGroups(en, CATALOGUE).flatMap((group) =>
      group.choices.map((choice) => choice.label),
    );

    expect(labels).toContain("Sinus rhythm 80/min");
    expect(labels).toContain("Asystole");
    expect(labels[0]).toBe("No change");
  });

  it("SO-08 leaves out the preset group when there are no presets", () => {
    const groups = nextShockGroups(cs, { rhythms: [SINUS], presets: [] });

    expect(groups.map((group) => group.label)).toEqual([undefined, "Sinusové"]);
    expect(groups[0]?.choices[0]?.label).toBe("Beze změny");
  });
});

describe("valueOfOutcome and outcomeOfValue", () => {
  it.each([
    [null, NO_OUTCOME_VALUE],
    [undefined, NO_OUTCOME_VALUE],
    [{ kind: "unchanged" }, NO_OUTCOME_VALUE],
    [{ kind: "preset", presetId: "rosc" }, "preset:rosc"],
    [{ kind: "rhythm", rhythmId: "vf", rateBpm: 200 }, "rhythm:vf"],
  ])("SO-08 gives the select the value of %j", (outcome, value) => {
    expect(
      valueOfOutcome(outcome === null ? null : ShockOutcomeSchema.safeParse(outcome).data),
    ).toBe(value);
  });

  it("SO-08 turns a choice into the outcome to arm", () => {
    expect(outcomeOfValue("none", CATALOGUE)).toBeNull();
    expect(outcomeOfValue("preset:rosc", CATALOGUE)).toEqual({ kind: "preset", presetId: "rosc" });
    expect(outcomeOfValue("rhythm:sinus", CATALOGUE)).toEqual({
      kind: "rhythm",
      rhythmId: "sinus",
      rateBpm: 80,
    });
    expect(outcomeOfValue("rhythm:asystole", CATALOGUE)).toEqual({
      kind: "rhythm",
      rhythmId: "asystole",
    });
  });

  it.each(["", "preset:no-such", "rhythm:no-such", "sinus", "card:1"])(
    "SO-08 refuses the value %j",
    (value) => {
      expect(outcomeOfValue(value, CATALOGUE)).toBeUndefined();
    },
  );
});

describe("previewText", () => {
  it("SO-08 names a preset by its label", () => {
    const outcome = ShockOutcomeSchema.parse({ kind: "preset", presetId: "rosc" });

    expect(previewText(en, CATALOGUE, outcome)).toBe(
      "→ Return of spontaneous circulation (applies to one shock only)",
    );
    expect(previewText(cs, CATALOGUE, outcome)).toBe(
      "→ Obnovení spontánního oběhu (platí jen pro 1 výboj)",
    );
  });

  it("SO-08 names a rhythm with its rate: the given one, the default one, or none", () => {
    const rate = (id: string, rateBpm?: number): string | undefined =>
      outcomeText(
        en,
        CATALOGUE,
        ShockOutcomeSchema.parse({
          kind: "rhythm",
          rhythmId: id,
          ...(rateBpm === undefined ? {} : { rateBpm }),
        }),
      );

    expect(rate("sinus", 70)).toBe("Sinus rhythm 70/min");
    expect(rate("sinus")).toBe("Sinus rhythm 80/min");
    expect(rate("asystole")).toBe("Asystole");
  });

  it("SO-08 falls back to the id for something the catalogue lacks", () => {
    expect(
      outcomeText(en, CATALOGUE, ShockOutcomeSchema.parse({ kind: "preset", presetId: "gone" })),
    ).toBe("gone");
    expect(
      outcomeText(en, CATALOGUE, ShockOutcomeSchema.parse({ kind: "rhythm", rhythmId: "gone" })),
    ).toBe("gone");
  });

  it("SO-08 has no preview for nothing armed", () => {
    expect(previewText(en, CATALOGUE, null)).toBeUndefined();
    expect(previewText(en, CATALOGUE, undefined)).toBeUndefined();
    expect(previewText(en, CATALOGUE, { kind: "unchanged" })).toBeUndefined();
  });
});
