import type { Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { PhaseProgress, ScenarioProgress, TextLocale } from "@openresus/protocol";
import type { ScenarioDefinition, ScenarioPhase } from "@openresus/scenario-engine/authoring";

import { rhythmText } from "./rhythm-text.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The patient of a phase. */
type PhasePatient = ScenarioPhase["patient"];

/** Most vitals of a phase that line 2 of its card names, after the rhythm. */
export const MAX_CARD_VITALS = 2;

/** The tag of an automatic transition into a phase (line 3 of its card). */
export interface PhaseTagModel {
  /** The label of the transition, in the language of the page. */
  readonly label: string;
  /** The scenario takes the transition by itself (mode `auto`): the card says AUTO. */
  readonly auto: boolean;
  /** "AUTO <label>" in the mode `auto`, "<label>" in the mode `ask`. */
  readonly text: string;
}

/** One card of the phase strip (MX-12, MX-13). */
export interface PhaseCardModel {
  readonly id: PhaseProgress["id"];
  /** The 1-based number of the phase. */
  readonly number: number;
  readonly title: string;
  readonly state: PhaseProgress["state"];
  readonly deterioration: boolean;
  /** Line 1: "<n> · <title>", "✓ · <title>" for a past phase. */
  readonly heading: string;
  /** Line 2: the rhythm of the phase and up to two of its vitals; `undefined` without a definition. */
  readonly sets: string | undefined;
  /** The word "deterioration" of a deterioration phase, shown after line 2 (never colour alone). */
  readonly flag: string | undefined;
  /** Line 3: the tag of the first automatic transition into the phase. */
  readonly tag: PhaseTagModel | undefined;
  /** What a screen reader reads: number, title, state words, what the phase sets and the tag. */
  readonly accessibleName: string;
}

/** What {@link phaseCardsOf} reads. */
export interface PhaseCardsInput {
  readonly t: Translate;
  /** The language of the texts of the scenario file. */
  readonly locale: TextLocale;
  readonly view: ScenarioProgress;
  /** The scenario file of the session; `undefined` for a scenario this build does not have. */
  readonly definition: ScenarioDefinition | undefined;
}

/** A vital with its label, `undefined` when the phase does not set it. */
interface VitalPair {
  readonly label: string;
  readonly value: number | string | undefined;
}

/** "90/60", or "90" without a diastolic value; `undefined` without a systolic one. */
function pressureOf(vitals: PhasePatient["vitals"]): string | undefined {
  if (vitals?.systolic === undefined) {
    return undefined;
  }
  return vitals.diastolic === undefined
    ? String(vitals.systolic)
    : `${String(vitals.systolic)}/${String(vitals.diastolic)}`;
}

/** The vitals of the phase as line 2 names them, in the order of importance. */
function vitalParts(t: Translate, phase: ScenarioPhase): readonly string[] {
  const { vitals, rateBpm } = phase.patient;
  const pairs: readonly VitalPair[] = [
    { label: t("controlPanel.patient.hr"), value: vitals?.hr ?? rateBpm },
    { label: t("controlPanel.patient.bp"), value: pressureOf(vitals) },
    { label: t("controlPanel.patient.spo2"), value: vitals?.spo2 },
    { label: t("controlPanel.patient.etco2"), value: vitals?.etco2 },
    { label: t("controlPanel.patient.rr"), value: vitals?.rr },
    { label: t("controlPanel.patient.temperature"), value: vitals?.temperatureC },
  ];
  return pairs.flatMap((pair) =>
    pair.value === undefined ? [] : [`${pair.label} ${String(pair.value)}`],
  );
}

/**
 * What the phase applies to the patient: its rhythm and up to two of its vitals ("Sinus rhythm · HR
 * 100 · NIBP 90/60"). The same text is line 2 of the card and the "SETS" box of the jump dialog.
 *
 * @param t - The page translator.
 * @param phase - The phase of the scenario file.
 */
export function phaseSettingOf(t: Translate, phase: ScenarioPhase): string {
  return [
    rhythmText(t, phase.patient.rhythmId),
    ...vitalParts(t, phase).slice(0, MAX_CARD_VITALS),
  ].join(" · ");
}

/**
 * The tag of the first transition, in the order of the file, whose target is the phase and whose
 * source is not the instructor: "AUTO <label>" in the mode `auto`, "<label>" in `ask`.
 */
function tagOf(input: PhaseCardsInput, phaseId: string): PhaseTagModel | undefined {
  const { definition, view, locale, t } = input;
  for (const phase of definition?.phases ?? []) {
    for (const transition of phase.transitions) {
      if (transition.to === phaseId && transition.source !== "instructor") {
        const label = resolveLocalizedText(transition.label, locale);
        const auto = view.mode === "auto";
        return {
          label,
          auto,
          text: auto ? t("controlPanel.scenario.strip.tagAuto", { label }) : label,
        };
      }
    }
  }
  return undefined;
}

function headingOf(t: Translate, phase: PhaseProgress): string {
  return phase.state === "past"
    ? t("controlPanel.scenario.strip.done", { title: phase.title })
    : t("controlPanel.scenario.strip.numbered", { index: phase.index + 1, title: phase.title });
}

function nameOf(
  t: Translate,
  phase: PhaseProgress,
  parts: Pick<PhaseCardModel, "sets" | "flag" | "tag">,
): string {
  const words = [
    t("controlPanel.scenario.strip.name", { index: phase.index + 1, title: phase.title }),
    phase.state === "past" ? t("controlPanel.scenario.strip.past") : undefined,
    parts.flag,
    parts.sets,
    parts.tag?.text,
  ];
  return words.filter((word) => word !== undefined).join(", ");
}

/**
 * The cards of the phase strip (MX-12, MX-13), one per phase in the order of the scenario: the
 * heading, what the phase applies, the tag of the automatic transition into it, and the state.
 * Derived on the client from the built-in scenario file and `scenario:progress`. Pure.
 *
 * @param input - The translator, the language, the view and the scenario file.
 */
export function phaseCardsOf(input: PhaseCardsInput): readonly PhaseCardModel[] {
  const { t, view, definition } = input;
  return view.phases.map((phase) => {
    const file = definition?.phases.find((candidate) => candidate.id === phase.id);
    const parts = {
      sets: file === undefined ? undefined : phaseSettingOf(t, file),
      flag: phase.deterioration ? t("controlPanel.scenario.strip.deterioration") : undefined,
      tag: tagOf(input, phase.id),
    };
    return {
      id: phase.id,
      number: phase.index + 1,
      title: phase.title,
      state: phase.state,
      deterioration: phase.deterioration,
      heading: headingOf(t, phase),
      ...parts,
      accessibleName: nameOf(t, phase, parts),
    };
  });
}
