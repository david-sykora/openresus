import type {
  ScenarioDefinition,
  ScenarioPhase,
  ScenarioTransition,
} from "@openresus/scenario-engine";

import type { PlannedAction, PlannedStep, RunTimeMs } from "./run-plan.js";

/** A proposal of the scenario that waits for the instructor in the ask mode. */
export interface ProposalInterval {
  /** When the proposal opened. */
  readonly fromMs: RunTimeMs;
  /** When it closed (confirmed, rejected or replaced), `undefined` when it is open at the end of the plan. */
  readonly toMs: RunTimeMs | undefined;
  readonly phaseId: string;
  readonly transitionIndex: number;
  readonly source: ScenarioTransition["source"];
}

/** A phase the run entered and when. */
export interface PhaseEntry {
  readonly phaseId: string;
  readonly atMs: RunTimeMs;
}

/** What the model found out about a plan. */
export interface ModelResult {
  /** The phases the run entered, in order, with the time of the entry. */
  readonly entries: readonly PhaseEntry[];
  /** Every proposal that opened, in the order of opening. */
  readonly intervals: readonly ProposalInterval[];
  /** One text per command that has nothing to act on and per task of an entered phase that is not done. */
  readonly violations: readonly string[];
}

/** A proposal that is open now. */
interface OpenProposal {
  readonly fromMs: RunTimeMs;
  readonly phase: ScenarioPhase;
  readonly index: number;
  readonly transition: ScenarioTransition;
}

/** What makes a transition hold at one look at the scenario. */
type Edge = "none" | "shock" | "task";

/**
 * A model of the scenario `als-adult` in the ask mode, driven by the plan and by the scenario file
 * (its phases, transitions, times and tasks), so that a plan is checked against the scenario and
 * not against what the plan author remembers of it. It follows what the engine does
 * (`docs/architecture/scenarios.md`): a transition that holds opens a proposal when none is open;
 * a rejected one is suppressed until the phase is left; a confirmed one enters the phase; a forced
 * one is fired by index and ignores the suppression; a `time` transition holds when the phase is old
 * enough, and opens as soon as nothing else is open. It leaves out what `als-adult` does not use:
 * `patient` transitions, the `needs` of a task transition and the `minEnergyJ` of a monitor transition
 * (every shock holds). The real run guards the model: a command that the server refuses throws.
 */
class ScenarioModel {
  private readonly scenario: ScenarioDefinition;
  private readonly intervals: ProposalInterval[] = [];
  private readonly entries: PhaseEntry[] = [];
  private readonly violations: string[] = [];
  private readonly visited: ScenarioPhase[] = [];
  private readonly done = new Set<string>();
  private readonly suppressed = new Set<number>();
  private phase: ScenarioPhase | undefined;
  private enteredMs = 0;
  private freeSinceMs = 0;
  private ask = false;
  private open: OpenProposal | undefined;

  public constructor(scenario: ScenarioDefinition) {
    this.scenario = scenario;
  }

  /** Applies one step of the plan. */
  public apply(step: PlannedStep): void {
    this.evaluate(step.atMs, "none");
    this.perform(step.atMs, step.action);
  }

  /** Looks at the end of the plan once more and reports. */
  public finish(horizonMs: RunTimeMs): ModelResult {
    this.evaluate(horizonMs, "none");
    if (this.open !== undefined) {
      const { fromMs, phase, index, transition } = this.open;
      this.intervals.push({
        fromMs,
        toMs: undefined,
        phaseId: phase.id,
        transitionIndex: index,
        source: transition.source,
      });
    }
    for (const phase of this.visited) {
      for (const task of phase.tasks) {
        if (!this.done.has(task.id)) {
          this.violations.push(`the task ${task.id} of the phase ${phase.id} is not done`);
        }
      }
    }
    return { entries: this.entries, intervals: this.intervals, violations: this.violations };
  }

  private perform(atMs: RunTimeMs, action: PlannedAction): void {
    if (action.kind === "startRun") {
      this.enter(this.scenario.phases.at(0), atMs);
    } else if (action.kind === "askMode") {
      this.ask = true;
    } else if (action.kind === "shock") {
      this.markShock(action.energyJ);
      this.evaluate(atMs, "shock");
    } else if (action.kind === "task") {
      this.tick(atMs, action.taskId);
    } else if (action.kind === "confirmTransition") {
      this.confirm(atMs);
    } else if (action.kind === "rejectTransition") {
      this.reject(atMs);
    } else if (action.kind === "fireTransition") {
      this.fire(atMs, action.transitionIndex);
    }
  }

  private enter(phase: ScenarioPhase | undefined, atMs: RunTimeMs): void {
    this.close(atMs);
    this.phase = phase;
    this.enteredMs = atMs;
    this.freeSinceMs = atMs;
    this.suppressed.clear();
    if (phase !== undefined) {
      this.visited.push(phase);
      this.entries.push({ phaseId: phase.id, atMs });
      this.evaluate(atMs, "none");
    }
  }

  private markShock(energyJ: number): void {
    for (const task of this.phase?.tasks ?? []) {
      if (task.auto?.type === "defibrillate" && energyJ >= (task.auto.minEnergyJ ?? 0)) {
        this.done.add(task.id);
      }
    }
  }

  private tick(atMs: RunTimeMs, taskId: string): void {
    if (this.phase?.tasks.some((task) => task.id === taskId) === true) {
      this.done.add(taskId);
      this.evaluate(atMs, "task");
    } else {
      this.violations.push(
        `the task ${taskId} at ${String(atMs)} ms is not a task of the current phase`,
      );
    }
  }

  private confirm(atMs: RunTimeMs): void {
    const open = this.open;
    if (open === undefined) {
      this.violations.push(`confirmTransition at ${String(atMs)} ms: no proposal is open`);
      return;
    }
    this.enter(
      this.scenario.phases.find((phase) => phase.id === open.transition.to),
      atMs,
    );
  }

  private reject(atMs: RunTimeMs): void {
    const open = this.open;
    if (open === undefined) {
      this.violations.push(`rejectTransition at ${String(atMs)} ms: no proposal is open`);
      return;
    }
    this.suppressed.add(open.index);
    this.close(atMs);
    this.evaluate(atMs, "none");
  }

  private fire(atMs: RunTimeMs, index: number): void {
    const transition = this.phase?.transitions.at(index);
    if (transition === undefined) {
      this.violations.push(
        `fireTransition ${String(index)} at ${String(atMs)} ms: the phase has no such transition`,
      );
      return;
    }
    this.enter(
      this.scenario.phases.find((phase) => phase.id === transition.to),
      atMs,
    );
  }

  private close(atMs: RunTimeMs): void {
    if (this.open !== undefined) {
      const { fromMs, phase, index, transition } = this.open;
      this.intervals.push({
        fromMs,
        toMs: atMs,
        phaseId: phase.id,
        transitionIndex: index,
        source: transition.source,
      });
      this.open = undefined;
    }
    this.freeSinceMs = atMs;
  }

  private holds(transition: ScenarioTransition, atMs: RunTimeMs, edge: Edge): boolean {
    if (transition.source === "monitor") {
      return edge === "shock";
    }
    if (transition.source === "time") {
      return atMs >= this.enteredMs + transition.condition.afterMs;
    }
    return transition.source === "task" && this.tasksDone(transition.condition.tasks);
  }

  private tasksDone(wanted: "all" | readonly string[]): boolean {
    const ids = wanted === "all" ? (this.phase?.tasks ?? []).map((task) => task.id) : wanted;
    return ids.every((id) => this.done.has(id));
  }

  /** Opens the first transition that holds when nothing is open (ask mode). */
  private evaluate(atMs: RunTimeMs, edge: Edge): void {
    const phase = this.phase;
    if (!this.ask || this.open !== undefined || phase === undefined) {
      return;
    }
    const index = phase.transitions.findIndex(
      (transition, at) => !this.suppressed.has(at) && this.holds(transition, atMs, edge),
    );
    const transition = index < 0 ? undefined : phase.transitions.at(index);
    if (transition !== undefined) {
      const dueMs =
        transition.source === "time" ? this.enteredMs + transition.condition.afterMs : atMs;
      this.open = { fromMs: Math.max(dueMs, this.freeSinceMs), phase, index, transition };
    }
  }
}

/**
 * Runs the plan through the model of the scenario.
 *
 * @param plan - The ordered plan.
 * @param scenario - The scenario the run plays.
 * @param horizonMs - How far to look after the last step, for a time transition that opens later.
 */
export function simulatePlan(
  plan: readonly PlannedStep[],
  scenario: ScenarioDefinition,
  horizonMs: RunTimeMs,
): ModelResult {
  const model = new ScenarioModel(scenario);
  for (const step of plan) {
    model.apply(step);
  }
  return model.finish(horizonMs);
}

/** The proposals that are open at a moment: opened at or before it and not closed before it. */
export function proposalsOpenAt(
  intervals: readonly ProposalInterval[],
  momentMs: RunTimeMs,
): readonly ProposalInterval[] {
  return intervals.filter(
    (interval) =>
      interval.fromMs <= momentMs && (interval.toMs === undefined || momentMs < interval.toMs),
  );
}
