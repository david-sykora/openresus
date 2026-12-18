import { PhaseIdSchema } from "@openresus/protocol";
import type { EventLogEntry } from "@openresus/protocol";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";
import type { TimelineItem } from "@openresus/timeline";

import { initialState } from "./initial-state.js";
import { step } from "./step.js";
import { itemOf, logEntry } from "./test-fixtures.test-support.js";

import type {
  EngineInput,
  EngineState,
  ScenarioCommand,
  ScenarioEffect,
  ScenarioEntry,
  StepResult,
  TickVitals,
} from "./engine-types.js";
import type { Rig } from "./test-fixtures.test-support.js";

/** A scenario being played in a test: the state, the run record so far and what the engine asked for. */
export interface Run {
  readonly rig: Rig;
  readonly state: EngineState;
  /** The run record: what the test wrote and what the engine appended (as server entries). */
  readonly log: readonly EventLogEntry[];
  /** Every effect the engine asked for, in order. */
  readonly effects: readonly ScenarioEffect[];
  /** Every entry the engine produced, in order. */
  readonly produced: readonly ScenarioEntry[];
  /** The result of the last input. */
  readonly last: StepResult | undefined;
}

/**
 * A scenario that is selected and not started.
 *
 * @param rig - The scenario and its checklist.
 * @returns The run.
 */
export function selected(rig: Rig): Run {
  return {
    rig,
    state: initialState(rig.definition),
    log: [],
    effects: [],
    produced: [],
    last: undefined,
  };
}

function appendProduced(
  log: readonly EventLogEntry[],
  entries: readonly ScenarioEntry[],
  atMs: number,
): readonly EventLogEntry[] {
  return entries.reduce(
    (acc, entry) => [...acc, logEntry(acc.length + 1, entry.type, entry.payload, "server", atMs)],
    log,
  );
}

function applyResult(
  run: Run,
  result: StepResult,
  atMs: number,
  log: readonly EventLogEntry[],
): Run {
  return {
    ...run,
    state: result.state,
    log: appendProduced(log, result.entries, atMs),
    effects: [...run.effects, ...result.effects],
    produced: [...run.produced, ...result.entries],
    last: result,
  };
}

/**
 * Feeds one input to the engine and records what comes out.
 *
 * @param run - The run.
 * @param input - The input.
 * @returns The run after the input.
 */
export function feed(run: Run, input: EngineInput): Run {
  return applyResult(
    run,
    step(run.rig.definition, run.rig.checklist, run.state, input),
    input.simulationMs,
    run.log,
  );
}

/** Starts the scenario at a time. */
export function start(run: Run, simulationMs = 0): Run {
  return feed(run, { type: "started", simulationMs });
}

/** Lets time pass with the given vitals. */
export function tick(run: Run, simulationMs: number, vitals: TickVitals = {}): Run {
  return feed(run, {
    type: "tick",
    vitals,
    evaluations: evaluateChecklist(run.rig.checklist, foldTimeline(run.log)),
    simulationMs,
  });
}

/** An instructor command to the scenario. */
export function command(run: Run, scenarioCommand: ScenarioCommand, simulationMs: number): Run {
  return feed(run, {
    type: "command",
    command: scenarioCommand,
    evaluations: evaluateChecklist(run.rig.checklist, foldTimeline(run.log)),
    simulationMs,
  });
}

/**
 * A new entry of the run (a device action, a mark, a command of the instructor): it is written to
 * the log and given to the engine with the evaluation of the checklist.
 *
 * @param run - The run.
 * @param type - The entry type.
 * @param payload - The payload as it is on the wire.
 * @param simulationMs - The time of the input; it is also the session time of the entry.
 * @param source - Who wrote the entry.
 * @returns The run.
 */
export function happen(
  run: Run,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  simulationMs: number,
  source: "device" | "instructor" | "server" = "instructor",
): Run {
  const entry = logEntry(run.log.length + 1, type, payload, source, simulationMs);
  const log = [...run.log, entry];
  const items = foldTimeline(log);
  const item: TimelineItem =
    items.find((candidate) => candidate.seq === entry.seq) ?? itemOf(entry);
  const result = step(run.rig.definition, run.rig.checklist, run.state, {
    type: "entry",
    item,
    evaluations: evaluateChecklist(run.rig.checklist, items),
    simulationMs,
  });
  return applyResult(run, result, simulationMs, log);
}

/** A shock of a device. */
export function shock(run: Run, energyJ: number, simulationMs: number, synchronized = false): Run {
  return happen(
    run,
    "defibrillate",
    { energyJ, synchronized, shockNumber: 1, at: simulationMs },
    simulationMs,
    "device",
  );
}

/** A mark by hand on a task. */
export function mark(run: Run, criterionId: string, simulationMs: number, markValue = "met"): Run {
  return happen(run, "markCriterion", { criterionId, mark: markValue }, simulationMs);
}

/** The instructor command to go to a phase. */
export function goToCommand(phaseId: string): ScenarioCommand {
  return { type: "goToPhase", phaseId: PhaseIdSchema.parse(phaseId) };
}

/** The instructor jumps to a phase. */
export function goTo(run: Run, phaseId: string, simulationMs: number): Run {
  return command(run, goToCommand(phaseId), simulationMs);
}

/** The phase the run is in. */
export function phaseOf(run: Run): string {
  return run.state.phaseId;
}
