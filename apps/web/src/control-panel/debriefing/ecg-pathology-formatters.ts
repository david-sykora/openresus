import { ECG_PATHOLOGY_PRESETS, STEMI_PRESETS } from "@openresus/protocol";
import type {
  EcgPathologyPresetId,
  EcgPathologyStage,
  EcgPathologyValue,
} from "@openresus/protocol";

import { formatter } from "./formatter-support.js";

import type { EntryFormatter, RowEntryType, Translate } from "./formatter-support.js";

/** The entry types about the ECG pathology of the patient. */
type EcgPathologyRowType = Extract<RowEntryType, "setEcgPathology">;

/** The presets that are STEMI presets (they have a stage). */
type StemiPresetId = (typeof STEMI_PRESETS)[number];

function isStemiPresetId(preset: EcgPathologyPresetId): preset is StemiPresetId {
  return STEMI_PRESETS.some((id) => id === preset);
}

/** The name of a STEMI preset, in the language of the panel. */
function stemiPresetText(t: Translate, preset: StemiPresetId): string {
  switch (preset) {
    case "stemiProximalLad":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiProximalLad");
    case "stemiAnteroseptal":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiAnteroseptal");
    case "stemiAnterolateral":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiAnterolateral");
    case "stemiHighLateral":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiHighLateral");
    case "stemiInferiorRca":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiInferiorRca");
    case "stemiInferiorRcaRv":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiInferiorRcaRv");
    case "stemiInferolateralLcx":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiInferolateralLcx");
    case "stemiPosterior":
      return t("controlPanel.debriefing.ecgPathology.preset.stemiPosterior");
  }
}

/** The name of a preset that is not a STEMI preset, in the language of the panel. */
function otherPresetText(
  t: Translate,
  preset: Exclude<EcgPathologyPresetId, StemiPresetId>,
): string {
  switch (preset) {
    case "deWinter":
      return t("controlPanel.debriefing.ecgPathology.preset.deWinter");
    case "hyperacuteT":
      return t("controlPanel.debriefing.ecgPathology.preset.hyperacuteT");
    case "wellensA":
      return t("controlPanel.debriefing.ecgPathology.preset.wellensA");
    case "wellensB":
      return t("controlPanel.debriefing.ecgPathology.preset.wellensB");
    case "nsteLateral":
      return t("controlPanel.debriefing.ecgPathology.preset.nsteLateral");
    case "nsteInferior":
      return t("controlPanel.debriefing.ecgPathology.preset.nsteInferior");
    case "diffuseSubendocardial":
      return t("controlPanel.debriefing.ecgPathology.preset.diffuseSubendocardial");
  }
}

function presetText(t: Translate, preset: EcgPathologyPresetId): string {
  return isStemiPresetId(preset) ? stemiPresetText(t, preset) : otherPresetText(t, preset);
}

/** The name of a stage of an infarction, in the language of the panel. */
function stageText(t: Translate, stage: EcgPathologyStage): string {
  switch (stage) {
    case "hyperacute":
      return t("controlPanel.debriefing.ecgPathology.stage.hyperacute");
    case "acute":
      return t("controlPanel.debriefing.ecgPathology.stage.acute");
    case "evolved":
      return t("controlPanel.debriefing.ecgPathology.stage.evolved");
    case "old":
      return t("controlPanel.debriefing.ecgPathology.stage.old");
    case "reperfused":
      return t("controlPanel.debriefing.ecgPathology.stage.reperfused");
  }
}

/**
 * The ST value with one decimal and the separator of the locale (`4,5`, `2,0`): the whole millimetres
 * and the tenth go to a message of the locale that holds the separator.
 */
function stText(t: Translate, stMm: number): string {
  const tenths = Math.round(stMm * 10);
  return t("controlPanel.debriefing.ecgPathology.stValue", {
    whole: Math.trunc(tenths / 10),
    tenth: tenths % 10,
  });
}

/**
 * The pattern of a pathology: a STEMI preset "{preset}, {st} mm, {stage}", a preset with an
 * ST range "{preset}, {st} mm", a fixed preset "{preset}" and none the word for no ischemia.
 */
function patternText(t: Translate, value: EcgPathologyValue): string {
  if (value.preset === "none") {
    return t("controlPanel.debriefing.ecgPathology.none");
  }
  const preset = presetText(t, value.preset);
  const { st } = ECG_PATHOLOGY_PRESETS[value.preset];
  if (value.stMm === null || st === null) {
    return preset;
  }
  return value.stage === null
    ? t("controlPanel.debriefing.ecgPathology.patternSt", { preset, st: stText(t, value.stMm) })
    : t("controlPanel.debriefing.ecgPathology.patternStemi", {
        preset,
        st: stText(t, value.stMm),
        stage: stageText(t, value.stage),
      });
}

/** Formatter of the entry about the ECG pathology of the patient (DB-04). */
export const ECG_PATHOLOGY_FORMATTERS: Readonly<Record<EcgPathologyRowType, EntryFormatter>> = {
  setEcgPathology: formatter("setEcgPathology", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.setEcgPathology", { pattern: patternText(t, entry.payload) }),
  ),
};
