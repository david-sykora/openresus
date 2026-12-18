import type { TranslationKey, Translator } from "@openresus/i18n";
import { EcgPathologyPresetSchema, EcgPathologyStageSchema } from "@openresus/protocol";
import type {
  EcgPathologyGroup,
  EcgPathologyPreset,
  EcgPathologyStDirection,
  EcgPathologyStage,
} from "@openresus/protocol";

import { presetInfoOf } from "./ischemia-model.js";

/** Translates one key. */
type Translate = Translator["t"];

/** A preset and the key of its text (IC-10); `none` is "No ischemia". */
interface PresetText {
  readonly preset: EcgPathologyPreset;
  readonly key: TranslationKey;
}

/** A stage and the key of its text (IC-10). */
interface StageText {
  readonly stage: EcgPathologyStage;
  readonly key: TranslationKey;
}

/** A group and the key of its heading (IC-02). */
interface GroupText {
  readonly group: EcgPathologyGroup;
  readonly key: TranslationKey;
}

const PRESET_TEXTS = [
  { preset: "none", key: "controlPanel.patient.ischemia.none" },
  { preset: "stemiProximalLad", key: "controlPanel.patient.ischemia.preset.stemiProximalLad" },
  { preset: "stemiAnteroseptal", key: "controlPanel.patient.ischemia.preset.stemiAnteroseptal" },
  { preset: "stemiAnterolateral", key: "controlPanel.patient.ischemia.preset.stemiAnterolateral" },
  { preset: "stemiHighLateral", key: "controlPanel.patient.ischemia.preset.stemiHighLateral" },
  { preset: "stemiInferiorRca", key: "controlPanel.patient.ischemia.preset.stemiInferiorRca" },
  { preset: "stemiInferiorRcaRv", key: "controlPanel.patient.ischemia.preset.stemiInferiorRcaRv" },
  {
    preset: "stemiInferolateralLcx",
    key: "controlPanel.patient.ischemia.preset.stemiInferolateralLcx",
  },
  { preset: "stemiPosterior", key: "controlPanel.patient.ischemia.preset.stemiPosterior" },
  { preset: "deWinter", key: "controlPanel.patient.ischemia.preset.deWinter" },
  { preset: "hyperacuteT", key: "controlPanel.patient.ischemia.preset.hyperacuteT" },
  { preset: "wellensA", key: "controlPanel.patient.ischemia.preset.wellensA" },
  { preset: "wellensB", key: "controlPanel.patient.ischemia.preset.wellensB" },
  { preset: "nsteLateral", key: "controlPanel.patient.ischemia.preset.nsteLateral" },
  { preset: "nsteInferior", key: "controlPanel.patient.ischemia.preset.nsteInferior" },
  {
    preset: "diffuseSubendocardial",
    key: "controlPanel.patient.ischemia.preset.diffuseSubendocardial",
  },
] as const satisfies readonly PresetText[];

const STAGE_TEXTS = [
  { stage: "hyperacute", key: "controlPanel.patient.ischemia.stage.hyperacute" },
  { stage: "acute", key: "controlPanel.patient.ischemia.stage.acute" },
  { stage: "evolved", key: "controlPanel.patient.ischemia.stage.evolved" },
  { stage: "old", key: "controlPanel.patient.ischemia.stage.old" },
  { stage: "reperfused", key: "controlPanel.patient.ischemia.stage.reperfused" },
] as const satisfies readonly StageText[];

/** The groups in the order of the presets. */
const GROUP_TEXTS = [
  { group: "stemi", key: "controlPanel.patient.ischemia.group.stemi" },
  { group: "equivalent", key: "controlPanel.patient.ischemia.group.equivalent" },
  { group: "nste", key: "controlPanel.patient.ischemia.group.nste" },
] as const satisfies readonly GroupText[];

/** One choice of a select. */
export interface IschemiaChoice {
  readonly value: string;
  readonly label: string;
}

/** A labelled run of choices; the first group of the pattern select has no label. */
export interface IschemiaGroup {
  readonly label: string | undefined;
  readonly choices: readonly IschemiaChoice[];
}

/**
 * The text of a preset.
 *
 * @param t - Translator.
 * @param preset - A preset or `none`.
 */
export function presetLabel(t: Translate, preset: EcgPathologyPreset): string {
  const text = PRESET_TEXTS.find((item) => item.preset === preset);
  // A preset without a text cannot happen (a test lists every preset); the id is the last resort.
  return text === undefined ? preset : t(text.key);
}

/**
 * The text of a stage.
 *
 * @param t - Translator.
 * @param stage - A stage.
 */
export function stageLabel(t: Translate, stage: EcgPathologyStage): string {
  const text = STAGE_TEXTS.find((item) => item.stage === stage);
  // A stage without a text cannot happen (a test lists every stage); the id is the last resort.
  return text === undefined ? stage : t(text.key);
}

/**
 * The choices of the "Pattern" select (IC-02): "No ischemia" first, then the groups STEMI,
 * Equivalents and NSTE with their presets in the order of `ECG_PATHOLOGY_PRESETS`.
 *
 * @param t - Translator.
 */
export function patternGroups(t: Translate): readonly IschemiaGroup[] {
  const presets = EcgPathologyPresetSchema.options.filter((preset) => preset !== "none");
  const groups: IschemiaGroup[] = [
    { label: undefined, choices: [{ value: "none", label: presetLabel(t, "none") }] },
  ];
  for (const { group, key } of GROUP_TEXTS) {
    const choices = presets
      .filter((preset) => presetInfoOf(preset)?.group === group)
      .map((preset) => ({ value: preset, label: presetLabel(t, preset) }));
    groups.push({ label: t(key), choices });
  }
  return groups;
}

/**
 * The choices of the "Stage" select (IC-04): the five stages in order.
 *
 * @param t - Translator.
 */
export function stageGroups(t: Translate): readonly IschemiaGroup[] {
  const choices = EcgPathologyStageSchema.options.map((stage) => ({
    value: stage,
    label: stageLabel(t, stage),
  }));
  return [{ label: undefined, choices }];
}

/**
 * The label of the ST stepper (IC-03): "ST elevation (V3)" or "ST depression (V3)".
 *
 * @param t - Translator.
 * @param direction - Whether the value is an elevation or the depth of a depression.
 * @param lead - The reference lead of the preset.
 */
export function stLabel(t: Translate, direction: EcgPathologyStDirection, lead: string): string {
  return direction === "elevation"
    ? t("controlPanel.patient.ischemia.stElevation", { lead })
    : t("controlPanel.patient.ischemia.stDepression", { lead });
}

/**
 * The ST value with one decimal and the separator of the locale, in mm: "4,5 mm" (IC-03).
 *
 * @param translator - Translator.
 * @param mm - The ST value.
 */
export function stValueText(translator: Translator, mm: number): string {
  const st = translator.formatNumber(mm, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return translator.t("controlPanel.patient.ischemia.stValue", { st });
}
