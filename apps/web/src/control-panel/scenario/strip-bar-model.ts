import type { Translator } from "@openresus/i18n";
import type { EventLogEntry, ScenarioPatientCommand, ScenarioProgress } from "@openresus/protocol";

import type { BoxModel } from "./box-model.js";

/** Translates one key. */
type Translate = Translator["t"];

/** A pending automatic transition or a proposal: "Cancel" and "Now", or "Reject" and "Confirm". */
export interface TransitionBarModel {
  readonly kind: "transition";
  readonly box: BoxModel;
}

/** The instructor changed the patient by hand since the phase was entered. */
export interface OverrideBarModel {
  readonly kind: "override";
  /** "Changed by hand: vital signs. The scenario goes on." */
  readonly text: string;
}

/** The bar under the phase strip, the first of three that applies (MX-15, MX-16). */
export type StripBarModel = TransitionBarModel | OverrideBarModel;

function whatWord(t: Translate, command: ScenarioPatientCommand): string {
  switch (command) {
    case "setRhythm":
      return t("controlPanel.scenario.bar.whatRhythm");
    case "setVitals":
      return t("controlPanel.scenario.bar.whatVitals");
    case "setHemodynamics":
      return t("controlPanel.scenario.bar.whatHemodynamics");
    case "applyPreset":
      return t("controlPanel.scenario.bar.whatPreset");
    default: {
      const unexpected: never = command;
      return unexpected;
    }
  }
}

/**
 * What the instructor changed by hand in the current phase: the commands of the
 * `scenarioPatientOverridden` entries after the newest phase entry or re-application, each once,
 * in order.
 *
 * @param events - The event log.
 */
export function overriddenCommands(
  events: readonly EventLogEntry[],
): readonly ScenarioPatientCommand[] {
  const found: ScenarioPatientCommand[] = [];
  for (const entry of events) {
    if (entry.type === "scenarioPhaseEntered" || entry.type === "scenarioPatientReapplied") {
      found.length = 0;
    } else if (
      entry.type === "scenarioPatientOverridden" &&
      !found.includes(entry.payload.command)
    ) {
      found.push(entry.payload.command);
    }
  }
  return found;
}

/** "Changed by hand: rhythm, vital signs. The scenario goes on." */
function overrideText(t: Translate, commands: readonly ScenarioPatientCommand[]): string {
  const what =
    commands.length === 0
      ? t("controlPanel.scenario.bar.whatPatient")
      : commands.map((command) => whatWord(t, command)).join(", ");
  return t("controlPanel.scenario.bar.overridden", { what });
}

/**
 * The bar under the phase strip: a pending automatic transition or a proposal, else the manual
 * override while the scenario runs, else none; nothing while the scenario drives the patient and
 * nothing after its end (MX-15, MX-16). Pure.
 *
 * @param t - The page translator.
 * @param view - `scenario:progress`.
 * @param box - The pending transition or proposal at the scenario time now.
 * @param events - The event log, for what was changed by hand.
 */
export function stripBarOf(
  t: Translate,
  view: ScenarioProgress,
  box: BoxModel | undefined,
  events: readonly EventLogEntry[],
): StripBarModel | undefined {
  if (box !== undefined) {
    return { kind: "transition", box };
  }
  if (view.status !== "ended" && view.overridden) {
    return { kind: "override", text: overrideText(t, overriddenCommands(events)) };
  }
  return undefined;
}
