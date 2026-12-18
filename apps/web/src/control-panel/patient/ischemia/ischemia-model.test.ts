import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import {
  EcgPathologyPresetSchema,
  EcgPathologyStageSchema,
  EcgPathologyValueSchema,
  WaveformGeneratorSchema,
} from "@openresus/protocol";
import type { EcgPathologyPreset, EcgPathologyValue, PatientRhythm } from "@openresus/protocol";

import {
  patternGroups,
  presetLabel,
  stLabel,
  stValueText,
  stageGroups,
  stageLabel,
} from "./ischemia-labels.js";
import {
  pathologyHidden,
  presetInfoOf,
  rhythmShowsPathology,
  stControlOf,
  valueOfChosenPreset,
  valueOfStage,
  valueOfSt,
} from "./ischemia-model.js";

const EN = createTranslator({ locale: "en", catalogues });
const CS = createTranslator({ locale: "cs", catalogues });
const NONE: EcgPathologyValue = { preset: "none", stMm: null, stage: null };
const PRESETS = EcgPathologyPresetSchema.options;
const FIXED = ["hyperacuteT", "wellensA", "wellensB"] as const;

function value(
  preset: EcgPathologyPreset,
  stMm: number | null,
  stage: EcgPathologyValue["stage"],
): EcgPathologyValue {
  return { preset, stMm, stage };
}

function rhythm(
  id: string,
  params: Record<string, string | number | boolean> = {},
): Pick<PatientRhythm, "generator"> {
  return { generator: WaveformGeneratorSchema.parse({ id, params }) };
}

describe("IC-03 the ST value text", () => {
  it("IC-03 shows the ST value with one decimal and the separator of the language", () => {
    expect(stValueText(CS, 4.5)).toBe("4,5 mm");
    expect(stValueText(EN, 4.5)).toBe("4.5 mm");
    expect(stValueText(CS, 10)).toBe("10,0 mm");
    expect(stValueText(EN, 0.5)).toBe("0.5 mm");
  });
});

describe("IC-10 the texts", () => {
  it("IC-10 has a text for every preset and stage in both languages, none equal to its id", () => {
    for (const translator of [CS, EN]) {
      for (const preset of PRESETS) {
        expect(presetLabel(translator.t, preset)).not.toBe(preset);
      }
      for (const stage of EcgPathologyStageSchema.options) {
        expect(stageLabel(translator.t, stage)).not.toBe(stage);
      }
    }
  });

  it("IC-10 words the ST label by the direction of the preset and its reference lead", () => {
    expect(stLabel(CS.t, "elevation", "V3")).toBe("Elevace ST (V3)");
    expect(stLabel(CS.t, "depression", "aVF")).toBe("Deprese ST (aVF)");
    expect(stLabel(EN.t, "elevation", "III")).toBe("ST elevation (III)");
    expect(stLabel(EN.t, "depression", "V5")).toBe("ST depression (V5)");
  });
});

describe("IC-02 the choices of the pattern select", () => {
  it("IC-02 lists 'No ischemia' first, then STEMI (8), Equivalents (4) and NSTE (3) in protocol order", () => {
    const groups = patternGroups(CS.t);

    expect(groups.map((group) => group.label)).toEqual([undefined, "STEMI", "Ekvivalenty", "NSTE"]);
    expect(groups.map((group) => group.choices.length)).toEqual([1, 8, 4, 3]);
    expect(groups.flatMap((group) => group.choices.map((choice) => choice.value))).toEqual(PRESETS);
    expect(groups[0]?.choices[0]?.label).toBe("Bez ischemie");
  });

  it("IC-02 labels the groups in English", () => {
    expect(patternGroups(EN.t).map((group) => group.label)).toEqual([
      undefined,
      "STEMI",
      "Equivalents",
      "NSTE",
    ]);
  });

  it("IC-04 lists the five stages in order", () => {
    const [group] = stageGroups(CS.t);

    expect(group?.label).toBeUndefined();
    expect(group?.choices.map((choice) => choice.label)).toEqual([
      "Hyperakutní",
      "Akutní",
      "Vyvinuté (Q, inverze T)",
      "Staré (jen Q)",
      "Reperfundované",
    ]);
    expect(group?.choices.map((choice) => choice.value)).toEqual(EcgPathologyStageSchema.options);
  });
});

describe("IC-02 the command of a chosen preset", () => {
  it("IC-02 sends the default ST value of the preset, and a valid command for every preset", () => {
    for (const preset of PRESETS) {
      const sent = valueOfChosenPreset(preset, NONE);
      const info = presetInfoOf(preset);

      expect(sent.preset).toBe(preset);
      expect(sent.stMm).toBe(info?.st?.defaultMm ?? null);
      expect(EcgPathologyValueSchema.safeParse(sent).success).toBe(true);
    }
  });

  it("IC-02 starts a STEMI preset in the stage acute when the pattern before was not a STEMI preset", () => {
    expect(valueOfChosenPreset("stemiInferiorRca", NONE)).toEqual(
      value("stemiInferiorRca", 2, "acute"),
    );
    expect(valueOfChosenPreset("stemiInferiorRca", value("deWinter", 2, null)).stage).toBe("acute");
    expect(valueOfChosenPreset("stemiInferiorRca", value("wellensA", null, null)).stage).toBe(
      "acute",
    );
  });

  it("IC-02 keeps the stage when the pattern before was a STEMI preset", () => {
    for (const stage of EcgPathologyStageSchema.options) {
      expect(valueOfChosenPreset("stemiPosterior", value("stemiHighLateral", 1.5, stage))).toEqual(
        value("stemiPosterior", 2, stage),
      );
    }
  });

  it("IC-02 sends no stage for a preset that is not a STEMI preset, whatever the stage before", () => {
    expect(valueOfChosenPreset("nsteLateral", value("stemiProximalLad", 4.5, "old"))).toEqual(
      value("nsteLateral", 1.5, null),
    );
    expect(valueOfChosenPreset("wellensA", value("stemiProximalLad", 4.5, "old"))).toEqual(
      value("wellensA", null, null),
    );
  });

  it("IC-02 'No ischemia' sends preset none without ST value and stage", () => {
    expect(valueOfChosenPreset("none", value("stemiProximalLad", 4.5, "evolved"))).toEqual(NONE);
  });
});

describe("IC-03 IC-04 the ST value and the stage", () => {
  it("IC-03 offers an ST control with the lead and direction of the table for the presets that have one", () => {
    expect(stControlOf("stemiProximalLad")?.lead).toBe("V3");
    expect(stControlOf("stemiProximalLad")?.range.direction).toBe("elevation");
    expect(stControlOf("deWinter")?.range.direction).toBe("depression");
    expect(stControlOf("nsteInferior")?.lead).toBe("aVF");
    expect(stControlOf("nsteLateral")?.lead).toBe("V5");
  });

  it("IC-03 offers no ST control for none and the fixed presets", () => {
    expect(stControlOf("none")).toBeNull();
    for (const preset of FIXED) {
      expect(stControlOf(preset)).toBeNull();
    }
  });

  it("IC-03 sends the new ST value with the preset and the stage of now", () => {
    expect(valueOfSt(value("stemiInferiorRca", 2, "evolved"), 3)).toEqual(
      value("stemiInferiorRca", 3, "evolved"),
    );
    expect(valueOfSt(value("deWinter", 2, null), 0.5)).toEqual(value("deWinter", 0.5, null));
  });

  it("IC-04 sends the new stage with the preset and the ST value of now", () => {
    expect(valueOfStage(value("stemiInferiorRca", 3, "acute"), "old")).toEqual(
      value("stemiInferiorRca", 3, "old"),
    );
  });
});

describe("IC-06 whether the rhythm shows the pathology", () => {
  const SHOWS = [
    rhythm("sinus", { morphology: "normal" }),
    rhythm("av-block-1"),
    rhythm("wenckebach"),
    rhythm("mobitz-2"),
    rhythm("atrial-fibrillation"),
    rhythm("atrial-flutter"),
    rhythm("svt"),
    rhythm("junctional"),
  ];
  const HIDES = [
    rhythm("sinus", { morphology: "bundle-branch-block" }),
    rhythm("sinus", { morphology: "right-bundle-branch-block" }),
    rhythm("ventricular"),
    rhythm("polymorphic-vt"),
    rhythm("paced"),
    rhythm("av-block-3"),
    rhythm("fibrillation"),
    rhythm("asystole"),
  ];

  it("IC-06 shows it for the sinus generator with the normal morphology and for the atrial, junctional and AV block 1 and 2 generators", () => {
    for (const item of SHOWS) {
      expect(rhythmShowsPathology(item)).toBe(true);
    }
  });

  it("IC-06 does not show it for bundle-branch block, ventricular, paced, AV block 3, fibrillation and asystole", () => {
    for (const item of HIDES) {
      expect(rhythmShowsPathology(item)).toBe(false);
    }
  });

  it("IC-06 takes a generator the table does not list, and a sinus without a known morphology, as not showing", () => {
    expect(rhythmShowsPathology(rhythm("beat-template", { template: "normal" }))).toBe(false);
    expect(rhythmShowsPathology(rhythm("sinus"))).toBe(false);
    expect(rhythmShowsPathology(rhythm("sinus", { morphology: "other" }))).toBe(false);
  });

  it("IC-06 says 'hidden' only while a preset is set and the rhythm does not show it", () => {
    const hidden = rhythm("ventricular");
    const shown = rhythm("junctional");

    expect(pathologyHidden({ preset: "stemiPosterior" }, hidden)).toBe(true);
    expect(pathologyHidden({ preset: "wellensA" }, hidden)).toBe(true);
    expect(pathologyHidden({ preset: "none" }, hidden)).toBe(false);
    expect(pathologyHidden({ preset: "stemiPosterior" }, shown)).toBe(false);
  });
});
