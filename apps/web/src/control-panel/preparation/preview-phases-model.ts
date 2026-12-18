import type { Translator } from "@openresus/i18n";
import type { DeviceActionType } from "@openresus/protocol";

import { rhythmText } from "../scenario/rhythm-text.js";
import { requiredWordsOf } from "./scenario-list-model.js";

import type { MissingWord } from "./scenario-availability.js";

/** A transition of a phase as the preview reads it. */
export interface PreviewTransitionSource {
  /** The id of the phase it leads to. */
  readonly to: string;
  readonly label: string;
  readonly deterioration: boolean;
}

/**
 * A phase as the preview reads it: the shape of a phase of `GET /api/scenarios/:id`, which a detail
 * derived from an imported definition has too.
 */
export interface PreviewPhaseSource {
  readonly id: string;
  readonly title: string;
  readonly deterioration: boolean;
  readonly rhythmId: string;
  readonly tasks: readonly object[];
  readonly transitions: readonly PreviewTransitionSource[];
}

/** What the preview reads of a scenario detail. */
export interface PreviewDetailSource {
  readonly phases: readonly PreviewPhaseSource[];
}

/** One line "→ <target> · <label>" of a phase (SI-41). */
export interface PreviewTransitionRow {
  readonly text: string;
  /** The danger word when the transition or its target is a deterioration; never colour alone. */
  readonly flag: string | undefined;
}

/** One phase of the list (SI-41, SI-42). */
export interface PreviewPhaseRow {
  readonly id: string;
  /** Line 1. */
  readonly title: string;
  /** Line 2: the rhythm with its rate and the number of the tasks. */
  readonly sets: string;
  /** The transitions in file order; empty for a phase that ends the scenario or a branch. */
  readonly transitions: readonly PreviewTransitionRow[];
  /** "End of the scenario" or "End of the branch (deterioration)" for a phase without transitions. */
  readonly end: string | undefined;
}

/** The section "Phases and transitions" of the preview (SI-40..SI-43). */
export interface PreviewPhasesModel {
  readonly heading: string;
  readonly rows: readonly PreviewPhaseRow[];
  /** "The monitor must be able to: …"; `undefined` for a scenario without device actions. */
  readonly monitorNeeds: string | undefined;
}

/** The patient of a phase as {@link ratesOfDefinition} reads it. */
export interface RatePatientSource {
  readonly rateBpm?: number | undefined;
}

/** A phase of a definition as {@link ratesOfDefinition} reads it. */
export interface RatePhaseSource {
  readonly id: string;
  readonly patient: RatePatientSource;
}

/** What {@link ratesOfDefinition} reads of a scenario definition. */
export interface RateSource {
  readonly phases: readonly RatePhaseSource[];
}

/** The rate in beats per minute that a phase sets, by phase id; a phase that sets none is absent. */
export type PhaseRates = ReadonlyMap<string, number>;

/**
 * The rates the phases of a definition set (SI-41). The detail of `GET /api/scenarios/:id` carries
 * the rhythm of a phase but not its rate, so the preview reads the rates from the definition the
 * web app already has (built-in scenario) or derives (imported scenario).
 *
 * @param definition - The definition of the scenario; `undefined` when the web app has none.
 */
export function ratesOfDefinition(definition: RateSource | undefined): PhaseRates {
  return new Map(
    (definition?.phases ?? []).flatMap((phase) => {
      const { rateBpm } = phase.patient;
      return rateBpm === undefined ? [] : [[phase.id, rateBpm] as const];
    }),
  );
}

/** The keys of the words, none of which has a parameter. */
type WordKey =
  | "controlPanel.scenario.picker.missing.shock"
  | "controlPanel.scenario.picker.missing.sync"
  | "controlPanel.scenario.picker.missing.pacing"
  | "controlPanel.scenario.picker.missing.analysis"
  | "controlPanel.scenario.picker.missing.twelveLead";

/** The key of the text of a word of what a monitor must be able to do, the keys of the locked group (NT-13). */
function wordKey(word: MissingWord): WordKey {
  switch (word) {
    case "shock":
      return "controlPanel.scenario.picker.missing.shock";
    case "sync":
      return "controlPanel.scenario.picker.missing.sync";
    case "pacing":
      return "controlPanel.scenario.picker.missing.pacing";
    case "analysis":
      return "controlPanel.scenario.picker.missing.analysis";
    case "twelveLead":
      return "controlPanel.scenario.picker.missing.twelveLead";
    default: {
      const unexpected: never = word;
      return unexpected;
    }
  }
}

function setsOf(translator: Translator, phase: PreviewPhaseSource, rates: PhaseRates): string {
  const { t } = translator;
  const rhythm = rhythmText(t, phase.rhythmId);
  const rate = rates.get(phase.id);
  const rhythmLine =
    rate === undefined
      ? rhythm
      : t("controlPanel.preparation.scenario.previewPhases.rate", {
          rhythm,
          rate,
        });
  return phase.tasks.length === 0
    ? rhythmLine
    : `${rhythmLine} · ${t("controlPanel.preparation.scenario.previewPhases.tasks", { count: phase.tasks.length })}`;
}

function endOf(translator: Translator, phase: PreviewPhaseSource): string | undefined {
  if (phase.transitions.length > 0) {
    return undefined;
  }
  return phase.deterioration
    ? translator.t("controlPanel.preparation.scenario.previewPhases.endBranch")
    : translator.t("controlPanel.preparation.scenario.previewPhases.end");
}

function rowOf(
  translator: Translator,
  detail: PreviewDetailSource,
  phase: PreviewPhaseSource,
  rates: PhaseRates,
): PreviewPhaseRow {
  const { t } = translator;
  const transitions = phase.transitions.map((transition): PreviewTransitionRow => {
    const target = detail.phases.find((candidate) => candidate.id === transition.to);
    return {
      text: t("controlPanel.preparation.scenario.previewPhases.transition", {
        target: target?.title ?? transition.to,
        label: transition.label,
      }),
      flag:
        transition.deterioration || target?.deterioration === true
          ? t("controlPanel.scenario.strip.deterioration")
          : undefined,
    };
  });
  return {
    id: phase.id,
    title: phase.title,
    sets: setsOf(translator, phase, rates),
    transitions,
    end: endOf(translator, phase),
  };
}

/**
 * "The monitor must be able to: <words>." with the action words of the locked group joined by the
 * list format of the language (SI-43).
 *
 * @param translator - The page translator.
 * @param deviceActions - `deviceActions` of the list item.
 * @returns `undefined` for a scenario without device actions.
 */
export function monitorNeedsOf(
  translator: Translator,
  deviceActions: readonly DeviceActionType[],
): string | undefined {
  const words = requiredWordsOf({ deviceActions }).map((word) => translator.t(wordKey(word)));
  if (words.length === 0) {
    return undefined;
  }
  return translator.t("controlPanel.preparation.scenario.previewPhases.monitorNeeds", {
    words: new Intl.ListFormat(translator.locale, { style: "long", type: "conjunction" }).format(
      words,
    ),
  });
}

/**
 * The section "Phases and transitions · <n>" of the open preview (SI-40..SI-44): a row for every
 * phase in file order with what it sets and where it leads, and the line of what the monitor must
 * do. A pure function of the detail and the translator, so the preview of an imported scenario
 * reuses it.
 *
 * @param translator - The page translator.
 * @param detail - The detail of a scenario, or a detail derived from an imported definition.
 * @param deviceActions - `deviceActions` of the scenario's list item.
 * @param rates - The rates the phases set, see {@link ratesOfDefinition}.
 */
export function previewPhasesOf(
  translator: Translator,
  detail: PreviewDetailSource,
  deviceActions: readonly DeviceActionType[],
  rates: PhaseRates,
): PreviewPhasesModel {
  return {
    heading: translator.t("controlPanel.preparation.scenario.previewPhases.title", {
      count: detail.phases.length,
    }),
    rows: detail.phases.map((phase) => rowOf(translator, detail, phase, rates)),
    monitorNeeds: monitorNeedsOf(translator, deviceActions),
  };
}
