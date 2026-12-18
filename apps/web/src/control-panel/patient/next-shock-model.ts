import type { Translator } from "@openresus/i18n";
import { ShockOutcomeSchema } from "@openresus/protocol";
import type { PresetSummary, RhythmSummary, ShockOutcome } from "@openresus/protocol";

import { rhythmName } from "../shell/message-keys.js";
import { presetName } from "./catalogue-labels.js";
import { groupLabel } from "./group-label.js";
import { gridPresetsOf } from "./presets.js";
import { groupRhythms } from "./rhythm-groups.js";

type Translate = Translator["t"];

/** The value of the choice that arms nothing. */
export const NO_OUTCOME_VALUE = "none";

const PRESET_PREFIX = "preset:";
const RHYTHM_PREFIX = "rhythm:";

/** One choice of the select. */
export interface NextShockChoice {
  readonly value: string;
  readonly label: string;
}

/** A labelled run of choices; the first group has no label. */
export interface NextShockGroup {
  readonly label: string | undefined;
  readonly choices: readonly NextShockChoice[];
}

/** The catalogues the choices are made from. */
export interface NextShockCatalogue {
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
}

/** The rhythm with its rate, or without one when it has none. */
function rhythmWithRate(t: Translate, rhythm: RhythmSummary, rateBpm: number | null): string {
  const name = rhythmName(t, rhythm.labelKey) ?? rhythm.id;
  return rateBpm === null
    ? name
    : t("controlPanel.patient.nextShockRhythmRate", { rhythm: name, rate: rateBpm });
}

/**
 * The choices of the select (SO-08): "no change", the presets without worsening and improving, then
 * the rhythms in the groups of the all-rhythms list, each with its default rate.
 *
 * @param t - Translator.
 * @param catalogue - Rhythms and presets from the REST catalogue.
 * @returns The groups in display order.
 */
export function nextShockGroups(
  t: Translate,
  catalogue: NextShockCatalogue,
): readonly NextShockGroup[] {
  const groups: NextShockGroup[] = [
    {
      label: undefined,
      choices: [{ value: NO_OUTCOME_VALUE, label: t("controlPanel.patient.nextShockNone") }],
    },
    {
      label: t("controlPanel.patient.nextShockPresets"),
      choices: gridPresetsOf(catalogue.presets).map((preset) => ({
        value: `${PRESET_PREFIX}${preset.id}`,
        label: presetName(t, preset.labelKey) ?? preset.id,
      })),
    },
  ];
  for (const { rhythm, group } of groupRhythms(catalogue.rhythms)) {
    const choice: NextShockChoice = {
      value: `${RHYTHM_PREFIX}${rhythm.id}`,
      label: rhythmWithRate(t, rhythm, rhythm.defaultRateBpm),
    };
    const last = groups.at(-1);
    const label = groupLabel(t, group);
    if (last?.label === label) {
      groups[groups.length - 1] = { label, choices: [...last.choices, choice] };
    } else {
      groups.push({ label, choices: [choice] });
    }
  }
  return groups.filter((group) => group.choices.length > 0);
}

/**
 * The value of the select for the armed outcome; "no change" for nothing.
 *
 * @param outcome - What the server says is armed.
 */
export function valueOfOutcome(outcome: ShockOutcome | null | undefined): string {
  if (outcome?.kind === "preset") {
    return `${PRESET_PREFIX}${outcome.presetId}`;
  }
  return outcome?.kind === "rhythm" ? `${RHYTHM_PREFIX}${outcome.rhythmId}` : NO_OUTCOME_VALUE;
}

/**
 * The outcome a choice of the select arms; a rhythm carries its default rate, as the option shows it.
 *
 * @param value - The value of a choice.
 * @param catalogue - Rhythms and presets; a value that names neither is refused.
 * @returns `null` for "no change" (disarms); `undefined` for a value that is not a choice.
 */
export function outcomeOfValue(
  value: string,
  catalogue: NextShockCatalogue,
): ShockOutcome | null | undefined {
  if (value === NO_OUTCOME_VALUE) {
    return null;
  }
  const preset = catalogue.presets.find((item) => `${PRESET_PREFIX}${item.id}` === value);
  if (preset !== undefined) {
    return ShockOutcomeSchema.parse({ kind: "preset", presetId: preset.id });
  }
  const rhythm = catalogue.rhythms.find((item) => `${RHYTHM_PREFIX}${item.id}` === value);
  return rhythm === undefined
    ? undefined
    : ShockOutcomeSchema.parse({
        kind: "rhythm",
        rhythmId: rhythm.id,
        // The rate the option shows: without it the model would hold the current rate inside the range.
        ...(rhythm.defaultRateBpm === null ? {} : { rateBpm: rhythm.defaultRateBpm }),
      });
}

/**
 * The outcome in words for the preview: the preset label, or the rhythm label and its rate (the
 * default rate when the outcome has none; no rate for a rhythm without one).
 *
 * @param t - Translator.
 * @param catalogue - Rhythms and presets.
 * @param outcome - The armed outcome.
 * @returns The text; `undefined` for nothing armed.
 */
export function outcomeText(
  t: Translate,
  catalogue: NextShockCatalogue,
  outcome: ShockOutcome | null | undefined,
): string | undefined {
  if (outcome?.kind === "preset") {
    const preset = catalogue.presets.find((item) => item.id === outcome.presetId);
    return preset === undefined ? outcome.presetId : (presetName(t, preset.labelKey) ?? preset.id);
  }
  if (outcome?.kind === "rhythm") {
    const rhythm = catalogue.rhythms.find((item) => item.id === outcome.rhythmId);
    return rhythm === undefined
      ? outcome.rhythmId
      : rhythmWithRate(t, rhythm, outcome.rateBpm ?? rhythm.defaultRateBpm);
  }
  return undefined;
}

/**
 * The preview line "→ Sinus 80/min (applies to one shock only)".
 *
 * @param t - Translator.
 * @param catalogue - Rhythms and presets.
 * @param outcome - The armed outcome.
 * @returns The text; `undefined` for nothing armed.
 */
export function previewText(
  t: Translate,
  catalogue: NextShockCatalogue,
  outcome: ShockOutcome | null | undefined,
): string | undefined {
  const text = outcomeText(t, catalogue, outcome);
  return text === undefined
    ? undefined
    : t("controlPanel.patient.nextShockPreview", { outcome: text });
}
