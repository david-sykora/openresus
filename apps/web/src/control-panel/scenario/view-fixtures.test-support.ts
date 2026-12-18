import { EventLogEntrySchema, ScenarioProgressSchema } from "@openresus/protocol";
import type { ScenarioProgress, SessionScenario } from "@openresus/protocol";
import {
  compileChecklist,
  findBuiltinScenario,
  initialState,
  progress,
} from "@openresus/scenario-engine";
import type { EngineState } from "@openresus/scenario-engine/authoring";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";

/** The run started at this session time. */
export const RUN_STARTED_MS = 40_000;

/** The session time a test starts at: one minute and forty seconds of run time have passed. */
export const NOW_MS = 100_000;

/** The scenario of the tests: the real `als-adult`, so the tasks, phases and notes are the real ones. */
export const SCENARIO_ID = "als-adult";

/** The checklist id the scenario compiles to. */
export const CHECKLIST_ID = "scenario:als-adult:v2";

/** What {@link viewOf} lays over the initial state of the scenario. */
export interface ViewOptions {
  /** The current phase; the first phase by default. */
  readonly phaseId?: string;
  /** `running` by default. */
  readonly status?: EngineState["status"];
  readonly mode?: EngineState["mode"];
  readonly pending?: EngineState["pending"];
  readonly proposal?: EngineState["proposal"];
  readonly suppressed?: readonly number[];
  readonly endCause?: EngineState["endCause"];
  /** The entries of the log the evaluation reads (wire form). */
  readonly entries?: readonly Readonly<Record<string, unknown>>[];
  /** Scenario time the view is sent at; the time the test starts at by default. */
  readonly scenarioMs?: number;
  /** Scenario time the phase was entered at. */
  readonly enteredMs?: number;
}

/**
 * A real `scenario:progress` of `als-adult`, made by the engine from a state and the evaluation of
 * a log, so the view tests read what the server would send (the result is parsed by the schema).
 *
 * @param options - Phase, status, pending transition and the log.
 */
export function viewOf(options: ViewOptions = {}): ScenarioProgress {
  const definition = findBuiltinScenario(SCENARIO_ID);
  if (definition === undefined) {
    throw new Error("The built-in scenario is missing");
  }
  const { phaseId, entries, scenarioMs, enteredMs, ...overrides } = options;
  const initial = initialState(definition);
  const currentId = phaseId ?? initial.phaseId;
  const state: EngineState = {
    ...initial,
    status: "running",
    ...overrides,
    phaseId: currentId,
    phaseIndex: definition.phases.findIndex((phase) => phase.id === currentId),
    phaseEnteredAtMs: enteredMs ?? 0,
    startedAtMs: 0,
  };
  const checklist = compileChecklist(definition);
  const items = foldTimeline((entries ?? []).map((entry) => EventLogEntrySchema.parse(entry)));
  return ScenarioProgressSchema.parse(
    progress(
      definition,
      checklist,
      state,
      evaluateChecklist(checklist, items),
      scenarioMs ?? NOW_MS - RUN_STARTED_MS,
      "cs",
    ),
  );
}

/** `session:state.scenario` that goes with a view in the phase. */
export function summaryOf(view: ScenarioProgress): SessionScenario {
  const index = view.phases.findIndex((phase) => phase.state === "current");
  return {
    scenarioId: view.scenarioId,
    phaseId: view.current.id,
    phaseIndex: index,
    phaseCount: view.phases.length,
    mode: view.mode,
    ended: view.status === "ended",
    overridden: view.overridden,
  };
}

/** A shock the device delivered (an automatic entry). */
export function shock(seq: number, at: number, energyJ = 200): Readonly<Record<string, unknown>> {
  return {
    seq,
    sessionTimeMs: at,
    source: "device",
    deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
    type: "defibrillate",
    payload: { energyJ, synchronized: false, shockNumber: 1, at },
  };
}

/** A mark on a criterion. */
export function marked(
  seq: number,
  criterionId: string,
  mark: string,
  at: number,
): Readonly<Record<string, unknown>> {
  return {
    seq,
    sessionTimeMs: at,
    source: "instructor",
    type: "markCriterion",
    payload: { criterionId, mark },
  };
}

/** The phase entry the server writes when a phase is entered. */
export function phaseEntered(
  seq: number,
  at: number,
  toPhaseId: string,
  cause: "start" | "auto" | "jump" = "auto",
  toTitle?: string,
): Readonly<Record<string, unknown>> {
  return {
    seq,
    sessionTimeMs: at,
    source: "server",
    type: "scenarioPhaseEntered",
    payload: {
      fromPhaseId: null,
      toPhaseId,
      cause,
      scenarioMs: Math.max(0, at - RUN_STARTED_MS),
      ...(toTitle === undefined ? {} : { toTitle: { en: toTitle } }),
    },
  };
}
