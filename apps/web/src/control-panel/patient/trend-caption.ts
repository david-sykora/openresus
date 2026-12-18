import type { Translator } from "@openresus/i18n";
import type { PresetSummary } from "@openresus/protocol";

type Translate = Translator["t"];

/** The relative changes of a trend preset, as `GET /api/presets` lists them. */
export type VitalSteps = NonNullable<PresetSummary["vitalSteps"]>;

/** Separates the parts of a caption. */
const PART_SEPARATOR = " · ";

/** A step with its sign: "+5", "−5" (the minus sign U+2212). */
function signed(step: number): string {
  return `${step > 0 ? "+" : "−"}${String(Math.abs(step))}`;
}

function presentStep(step: number | undefined): step is number {
  return step !== undefined && step !== 0;
}

/** "NIBP −5" when both pressures step alike, "NIBP −5/−3" when they differ. */
function pressurePart(t: Translate, steps: VitalSteps): string | undefined {
  const { systolic, diastolic } = steps;
  const label = t("controlPanel.patient.bp");
  if (presentStep(systolic) && presentStep(diastolic) && systolic !== diastolic) {
    return `${label} ${signed(systolic)}/${signed(diastolic)}`;
  }
  const step = presentStep(systolic) ? systolic : diastolic;
  return presentStep(step) ? `${label} ${signed(step)}` : undefined;
}

function scalarPart(label: string, step: number | undefined): string | undefined {
  return presentStep(step) ? `${label} ${signed(step)}` : undefined;
}

/**
 * Words what a trend preset changes, built from its `vitalSteps`: "HR +5 · RR +2 · NIBP −5". The
 * order is heart rate, respiratory rate, blood pressure, SpO2, EtCO2; a vital without a step is
 * left out.
 *
 * @param t - Translator.
 * @param steps - The `vitalSteps` of the preset.
 * @returns The caption, or `undefined` when the preset changes none of these vitals.
 */
export function trendCaption(t: Translate, steps: VitalSteps): string | undefined {
  const parts = [
    scalarPart(t("controlPanel.patient.hr"), steps.hr),
    scalarPart(t("controlPanel.patient.rr"), steps.rr),
    pressurePart(t, steps),
    scalarPart(t("controlPanel.patient.spo2"), steps.spo2),
    scalarPart(t("controlPanel.patient.etco2"), steps.etco2),
  ].filter((part): part is string => part !== undefined);
  return parts.length === 0 ? undefined : parts.join(PART_SEPARATOR);
}
