import type {
  ChecklistId,
  EventLogEntry,
  LocalizedText,
  ScenarioId,
  SessionTimeMs,
} from "@openresus/protocol";
import type { ScenarioEffect, ScenarioEntry } from "@openresus/scenario-engine";

import { buildEntry } from "../event-entry.js";

/** The titles the server adds to the entries of the engine so the run log needs no definition. */
export interface EntryTitles {
  /** The title of the phase an entry of a phase or a transition leads to, in every language; absent for other entries. */
  readonly toTitle?: LocalizedText;
}

/**
 * The entry of the run record that a patient command of a phase becomes. The command is applied by
 * the server, so the source is `server`: only a command of the instructor marks the patient as
 * changed by hand. `setHemodynamics` is logged as `hemodynamicsChanged`, like
 * the command of the instructor.
 *
 * @param sessionTimeMs - Session time of the phase entry.
 * @param effect - The patient command of the phase.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 */
export function effectLogEntry(
  sessionTimeMs: SessionTimeMs,
  effect: ScenarioEffect,
): EventLogEntry {
  const origin = { sessionTimeMs };
  if (effect.type === "setHemodynamics") {
    return buildEntry(origin, "server", "hemodynamicsChanged", { value: effect.value });
  }
  const { type, ...payload } = effect;
  return buildEntry(origin, "server", type, payload);
}

/**
 * The entry of the run record that an entry of the engine becomes, with the title of the phase it
 * concerns where the run log shows it.
 *
 * @param sessionTimeMs - Session time of the entry.
 * @param entry - The entry the engine produced.
 * @param titles - The title to add.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 */
export function engineLogEntry(
  sessionTimeMs: SessionTimeMs,
  entry: ScenarioEntry,
  titles: EntryTitles,
): EventLogEntry {
  const withTitle = titles.toTitle === undefined ? {} : { toTitle: titles.toTitle };
  const shows =
    entry.type === "scenarioPhaseEntered" ||
    entry.type === "scenarioTransitionProposed" ||
    entry.type === "scenarioTransitionDismissed";
  return buildEntry({ sessionTimeMs }, "server", entry.type, {
    ...entry.payload,
    ...(shows ? withTitle : {}),
  });
}

/**
 * The entry `scenarioSelected`: the scenario of the session and the checklist it compiles to.
 *
 * @param sessionTimeMs - Session time of the selection.
 * @param selected - The scenario, its checklist and its title.
 * @returns The entry (its `seq` is a placeholder; storage assigns it).
 */
export function scenarioSelectedLogEntry(
  sessionTimeMs: SessionTimeMs,
  selected: SelectedScenario,
): EventLogEntry {
  return buildEntry({ sessionTimeMs }, "server", "scenarioSelected", {
    scenarioId: selected.scenarioId,
    checklistId: selected.checklistId,
    title: selected.title,
    scenarioMs: 0,
  });
}

/** What the entry `scenarioSelected` records. */
export interface SelectedScenario {
  readonly scenarioId: ScenarioId;
  readonly checklistId: ChecklistId;
  /** The title of the scenario in every language the definition has it in. */
  readonly title: LocalizedText;
}
