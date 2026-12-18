import { EventLogEntrySchema, NUMERIC_VITAL_SHAPE } from "@openresus/protocol";
import type { Checklist, EventLogEntry } from "@openresus/protocol";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";
import type { CriterionEvaluation, TimelineItem } from "@openresus/timeline";

import { compileChecklist } from "./compile-checklist.js";
import { validateScenario } from "./validate.js";

import type { ScenarioDefinition } from "./schema.js";
import type { ScenarioReferences } from "./validate-references.js";

/** The rhythms and vitals the test scenarios may use. */
export const REFERENCES: ScenarioReferences = {
  rhythmIds: ["vf-coarse", "vf-fine", "sinus", "asystole", "sinus-tachycardia", "vt-pulse"],
  vitalNames: Object.keys(NUMERIC_VITAL_SHAPE),
};

/** A text in both languages; the Czech text is the English one marked with a prefix, so a test sees which language it got. */
interface BilingualText {
  readonly en: string;
  readonly cs: string;
}

function text(english: string, czech: string): BilingualText {
  return { en: english, cs: czech };
}

/** A task of the test scenarios. */
export function task(
  id: string,
  extra: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return { id, label: text(`Task ${id}`, `Úkol ${id}`), ...extra };
}

/** A transition of the test scenarios. */
export function transition(
  source: string,
  to: string,
  condition: unknown,
  extra: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    source,
    to,
    label: text(`To ${to}`, `Na ${to}`),
    ...(condition === undefined ? {} : { condition }),
    ...extra,
  };
}

/** A phase of the test scenarios. */
export function phase(
  id: string,
  tasks: readonly Record<string, unknown>[],
  transitions: readonly Record<string, unknown>[],
  extra: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    id,
    title: text(`Phase ${id}`, `Fáze ${id}`),
    description: text(`Description of phase ${id}`, `Popis fáze ${id}`),
    patient: { rhythmId: "vf-coarse" },
    tasks,
    transitions,
    ...extra,
  };
}

const SHOCK_150 = { type: "defibrillate", minEnergyJ: 150 } as const;

function testPhases(): readonly Record<string, unknown>[] {
  return [
    phase(
      "start",
      [
        task("shock-task", { auto: SHOCK_150, deadlineMs: 60_000 }),
        task("kg-shock", { auto: { type: "defibrillate", minEnergyJPerKg: 4 } }),
        task("by-hand", { note: text("Note", "Poznámka") }),
      ],
      [
        transition("monitor", "second", SHOCK_150),
        transition("time", "worse", { afterMs: 120_000 }, { deterioration: true }),
        transition("instructor", "third", undefined),
      ],
      {
        patient: {
          rhythmId: "vf-coarse",
          rateBpm: 300,
          vitals: { spo2: 70 },
          hemodynamics: "unstable",
        },
      },
    ),
    phase(
      "second",
      [task("second-a"), task("second-b")],
      [
        transition("task", "third", { tasks: "all" }),
        transition("patient", "worse", { vital: "spo2", below: 80, forMs: 10_000 }),
        transition("instructor", "third", undefined),
      ],
      { patient: { rhythmId: "sinus" } },
    ),
    phase(
      "third",
      [task("third-a")],
      [transition("task", "done", { tasks: ["third-a"], needs: ["shock-task"] })],
      { patient: { rhythmId: "sinus-tachycardia" } },
    ),
    phase("worse", [task("worse-a")], [], {
      patient: { rhythmId: "asystole" },
      deterioration: true,
    }),
    phase("done", [], [], { patient: { rhythmId: "sinus" } }),
  ];
}

/**
 * The raw file of the test scenario (weight 20 kg). Five phases in file order: `start` (shock,
 * time and instructor transitions), `second` (task, patient and instructor transitions), `third`
 * (task transition with `needs`), `worse` (end of a deteriorating branch) and `done` (end).
 *
 * @param overrides - Fields of the raw file to replace.
 * @returns The raw file.
 */
export function scenarioInput(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    schemaVersion: 1,
    id: "test-scenario",
    version: 3,
    title: text("Test scenario", "Zkušební scénář"),
    summary: text("A story for tests.", "Příběh pro zkoušky."),
    briefing: text("For the team.", "Pro tým."),
    category: "arrest",
    patientGroup: "child",
    patient: { sex: "female", ageYears: 5.5, weightKg: 20 },
    clock: text("since the collapse", "od kolapsu"),
    estimatedMinutes: 10,
    keyTasks: ["shock-task"],
    phases: testPhases(),
    extraTasks: [{ id: "team", title: text("Team", "Tým"), tasks: [task("roles")] }],
    ...overrides,
  };
}

/**
 * The validated test scenario.
 *
 * @param overrides - Fields of the raw file to replace.
 * @returns The scenario; throws when the file is not valid.
 */
export function scenarioOf(overrides: Readonly<Record<string, unknown>> = {}): ScenarioDefinition {
  const result = validateScenario(scenarioInput(overrides), REFERENCES);
  if (result.definition === undefined) {
    throw new Error(`the test scenario is not valid: ${JSON.stringify(result.errors)}`);
  }
  return result.definition;
}

/** The checklist and the helpers a test of the engine needs for one scenario. */
export interface Rig {
  readonly definition: ScenarioDefinition;
  readonly checklist: Checklist;
}

/**
 * The test scenario with its compiled checklist.
 *
 * @param overrides - Fields of the raw file to replace.
 * @returns The scenario and the checklist.
 */
export function rigOf(overrides: Readonly<Record<string, unknown>> = {}): Rig {
  const definition = scenarioOf(overrides);
  return { definition, checklist: compileChecklist(definition) };
}

/**
 * A parsed entry of the event log.
 *
 * @param seq - Sequence number; the session time is `seq` seconds unless given.
 * @param type - The entry type.
 * @param payload - The payload as it is on the wire.
 * @param source - Who wrote it.
 * @param sessionTimeMs - Session time.
 * @returns The entry.
 */
export function logEntry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  source: "device" | "instructor" | "server" = "instructor",
  sessionTimeMs: number = seq * 1000,
): EventLogEntry {
  return EventLogEntrySchema.parse({ seq, type, payload, source, sessionTimeMs });
}

/**
 * The timeline item of one entry.
 *
 * @param entry - An entry.
 * @returns Its item.
 */
export function itemOf(entry: EventLogEntry): TimelineItem {
  const [found] = foldTimeline([entry]);
  if (found === undefined) {
    throw new Error("the entry gave no item");
  }
  return found;
}

/**
 * A shock of a device as a timeline item.
 *
 * @param seq - Sequence number.
 * @param energyJ - Energy in joules.
 * @param synchronized - Whether the shock was synchronised.
 * @returns The item.
 */
export function shockItem(seq: number, energyJ: number, synchronized = false): TimelineItem {
  return itemOf(
    logEntry(
      seq,
      "defibrillate",
      { energyJ, synchronized, shockNumber: 1, at: seq * 1000 },
      "device",
    ),
  );
}

/**
 * The evaluation of the checklist for a set of entries.
 *
 * @param checklist - The checklist.
 * @param entries - Entries of the log.
 * @returns One evaluation per criterion.
 */
export function evaluationsFor(
  checklist: Checklist,
  entries: readonly EventLogEntry[],
): readonly CriterionEvaluation[] {
  return evaluateChecklist(checklist, foldTimeline(entries));
}

/**
 * A mark by hand on a criterion.
 *
 * @param seq - Sequence number.
 * @param criterionId - The criterion.
 * @param mark - The mark.
 * @returns The entry.
 */
export function markEntry(seq: number, criterionId: string, mark = "met"): EventLogEntry {
  return logEntry(seq, "markCriterion", { criterionId, mark });
}
