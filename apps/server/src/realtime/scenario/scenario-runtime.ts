import type {
  Checklist,
  EventLogEntry,
  ScenarioProgress,
  ScenarioRefusalReason,
  SessionScenario,
  TextLocale,
} from "@openresus/protocol";
import {
  currentPhase,
  phaseEffects,
  progress,
  scenarioEntryOf,
  step,
} from "@openresus/scenario-engine";
import type {
  EngineInput,
  EngineState,
  ScenarioCommand,
  ScenarioDefinition,
  ScenarioEffect,
  ScenarioEntry,
  StepResult,
} from "@openresus/scenario-engine";
import type { CriterionEvaluation, TimelineItem } from "@openresus/timeline";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";

import { progressKey } from "./progress-key.js";
import { effectLogEntry, engineLogEntry } from "./scenario-log-entries.js";
import { titleOfEntry } from "./scenario-titles.js";

import type { EntryTitles } from "./scenario-log-entries.js";
import type { ScenarioPorts } from "./scenario-ports.js";

/** Where a tick comes from: the timer of the runtime, or the publication of a snapshot of the patient. */
export type TickOrigin = "timer" | "snapshot";

/** What a {@link ScenarioRuntime} starts from. */
export interface ScenarioRuntimeOptions {
  readonly definition: ScenarioDefinition;
  /** The checklist the scenario compiles to. */
  readonly checklist: Checklist;
  readonly ports: ScenarioPorts;
  /** The state to start from: `initialState` for a new selection, the replayed state after a restart. */
  readonly state: EngineState;
  /** The whole event log of the session so far, for the evaluation of the checklist. */
  readonly entries: readonly EventLogEntry[];
}

/** The items of the timeline and the evaluation of the checklist for one version of the log. */
interface Evaluated {
  readonly version: number;
  readonly items: readonly TimelineItem[];
  readonly evaluations: readonly CriterionEvaluation[];
}

/**
 * The scenario of one session: it holds the frozen definition, the compiled checklist and
 * the `EngineState`, feeds the pure engine with the clock, the vitals, the entries of the run
 * record and the commands of the instructor, writes the entries the engine produces (source
 * `server`), applies the patient commands of a phase through the patient runtime and tells the
 * instructors what changed. The engine decides; this class only carries it out.
 *
 * Entries the engine produced itself are never given back to it: `step` has already applied them
 * to the state, and the replay is the only place that reads them again.
 */
export class ScenarioRuntime {
  /** The scenario. */
  readonly definition: ScenarioDefinition;
  /** The checklist the scenario compiles to; the run's checklist while the scenario is selected. */
  readonly checklist: Checklist;
  private readonly ports: ScenarioPorts;
  private readonly entries: EventLogEntry[];
  private state: EngineState;
  private version = 0;
  private evaluated: Evaluated | undefined;
  private busy = false;
  /** Entries stored while the runtime was busy; they are given to the engine when it is free. */
  private readonly queued: EventLogEntry[] = [];
  /** The key of the view last sent to the instructors of each language. */
  private readonly lastProgressKeys = new Map<TextLocale, string>();
  private lastSummaryKey = "";

  /**
   * @param options - The scenario, its checklist, the ports, the starting state and the log.
   */
  constructor(options: ScenarioRuntimeOptions) {
    this.definition = options.definition;
    this.checklist = options.checklist;
    this.ports = options.ports;
    this.state = options.state;
    this.entries = [...options.entries];
  }

  /** @returns The state of the engine now. */
  engineState(): EngineState {
    return this.state;
  }

  /** @returns The small summary of the scenario for `session:state`. */
  summary(): SessionScenario {
    return {
      scenarioId: this.definition.id,
      phaseId: currentPhase(this.definition, this.state).id,
      phaseIndex: this.state.phaseIndex,
      phaseCount: this.definition.phases.length,
      mode: this.state.mode,
      ended: this.state.status === "ended",
      overridden: this.state.overridden,
    };
  }

  /**
   * @param locale - The language of the texts.
   * @returns The whole view of the scenario in that language (`scenario:progress`).
   */
  progress(locale: TextLocale): ScenarioProgress {
    return progress(
      this.definition,
      this.checklist,
      this.state,
      this.evaluate().evaluations,
      this.ports.simulationNowMs(),
      locale,
    );
  }

  /**
   * The whole view for an instructor that joins or changes its language, who gets it at once.
   * A language that has no view sent yet counts as sent with this one. When instructors of that
   * language already hold an older view (the view changed since the last tick, for example a
   * transition that began to hold), the new view goes to the whole language too, so none of them
   * misses a change. The socket that asks is left out of that emission, the caller sends it the
   * view itself.
   *
   * @param locale - The language of the instructor.
   * @param socketId - The socket of the instructor.
   * @returns The view in that language.
   */
  viewFor(locale: TextLocale, socketId: string): ScenarioProgress {
    const view = this.progress(locale);
    const key = progressKey(view);
    const known = this.lastProgressKeys.get(locale);
    this.lastProgressKeys.set(locale, key);
    if (known !== undefined && known !== key) {
      this.ports.emitProgress(locale, view, socketId);
    }
    return view;
  }

  /**
   * The run starts: the first phase is entered (cause `start`).
   *
   * @param simulationMs - The simulation time of the start; it is the place of the start of the
   *   scenario on the time base of the engine, and the replay of a restart needs the same number.
   */
  start(simulationMs: number): void {
    this.run({ type: "started", simulationMs }, true);
  }

  /**
   * Time passes: called with every snapshot the patient publishes and by the timer of the
   * runtime every second. It does nothing while the scenario is not running; while the run is
   * paused the simulation time stands still, so no countdown moves.
   *
   * @param origin - Where the tick comes from; a tick inside the publication of a snapshot does
   *   not publish the patient again.
   */
  tick(origin: TickOrigin): void {
    if (this.busy || this.state.status !== "running") {
      return;
    }
    try {
      const input: EngineInput = {
        type: "tick",
        vitals: this.ports.vitals(),
        evaluations: this.evaluate().evaluations,
        simulationMs: this.ports.simulationNowMs(),
      };
      this.run(input, origin === "timer");
    } catch (error: unknown) {
      // A tick has no caller: the failure is reported and the next tick tries again.
      this.ports.reportProblem(error, "ticking the scenario failed");
    }
  }

  /**
   * A new entry of the run record that the engine did not produce: a device action, a mark
   * of the instructor, a manual change of the patient. It is kept for the evaluation of the
   * checklist and given to the engine with the fresh evaluation.
   *
   * @param entry - The stored entry.
   */
  onEntry(entry: EventLogEntry): void {
    this.remember(entry);
    if (entry.type === "scenarioSelected" || scenarioEntryOf(entry) !== undefined) {
      return;
    }
    if (this.busy) {
      // Stored while the runtime writes (the publication of the patient can log a pacing capture):
      // the engine gets it as soon as the write is over.
      this.queued.push(entry);
      return;
    }
    this.feed(entry);
  }

  private feed(entry: EventLogEntry): void {
    const { items, evaluations } = this.evaluate();
    const item = items.find((candidate) => candidate.seq === entry.seq);
    if (item === undefined || this.state.status !== "running") {
      // A correction is no item, and a scenario that does not run has nothing to decide: the
      // evaluation may have changed, so the view is sent again.
      this.publish();
      return;
    }
    this.run(
      { type: "entry", item, evaluations, simulationMs: this.ports.simulationNowMs() },
      true,
    );
  }

  /**
   * An instructor command to the scenario.
   *
   * @param command - The command.
   * @returns The reason the engine refuses it; `undefined` when it applied.
   */
  command(command: ScenarioCommand): ScenarioRefusalReason | undefined {
    return this.run(
      {
        type: "command",
        command,
        evaluations: this.evaluate().evaluations,
        simulationMs: this.ports.simulationNowMs(),
      },
      true,
    );
  }

  /** The run ended: the scenario ends too, with the cause `stopped`, unless it has ended. */
  stop(): void {
    if (this.state.status !== "ended") {
      this.command({ type: "endScenario" });
    }
  }

  /**
   * Applies the patient of the current phase and logs it, so the patient takes the first phase at
   * once when the scenario is selected. The devices see one snapshot.
   */
  applyPhasePatient(): void {
    this.guarded(() => {
      this.applyEffects(phaseEffects(currentPhase(this.definition, this.state)), true);
    });
    this.publish();
  }

  /**
   * Applies the patient of the current phase after a restart, without an entry: the patient of a
   * restarted session starts from the initial patient, and a restart is no event of the scenario.
   */
  restorePhasePatient(): void {
    if (this.state.status !== "ended") {
      for (const effect of phaseEffects(currentPhase(this.definition, this.state))) {
        this.ports.applyPatient(effect);
      }
    }
  }

  /**
   * Takes the current summary as already sent, so the next tick that changes nothing sends
   * nothing. A restored scenario calls it: the instructors that join get the view with their join
   * ({@link ScenarioRuntime.viewFor}).
   */
  markSent(): void {
    this.lastSummaryKey = JSON.stringify(this.summary());
  }

  /**
   * Sends the view to the instructors of each language in use if it differs from what they were
   * sent last, and the summary to everyone if it changed. A view is computed only for a language
   * in use.
   */
  publish(): void {
    for (const locale of this.ports.locales()) {
      const view = this.progress(locale);
      const key = progressKey(view);
      if (key !== this.lastProgressKeys.get(locale)) {
        this.lastProgressKeys.set(locale, key);
        this.ports.emitProgress(locale, view);
      }
    }
    const summaryKey = JSON.stringify(this.summary());
    if (summaryKey !== this.lastSummaryKey) {
      this.lastSummaryKey = summaryKey;
      this.ports.emitState();
    }
  }

  private remember(entry: EventLogEntry): void {
    this.entries.push(entry);
    this.version += 1;
  }

  private evaluate(): Evaluated {
    if (this.evaluated?.version !== this.version) {
      const items = foldTimeline(this.entries);
      this.evaluated = {
        version: this.version,
        items,
        evaluations: evaluateChecklist(this.checklist, items),
      };
    }
    return this.evaluated;
  }

  private run(input: EngineInput, publishNow: boolean): ScenarioRefusalReason | undefined {
    const before = this.state;
    const result = step(this.definition, this.checklist, before, input);
    if (result.refusal !== undefined) {
      return result.refusal;
    }
    this.state = result.state;
    this.guarded(() => {
      this.write(before, result, publishNow);
    });
    this.publish();
    return undefined;
  }

  /** Runs a write with the runtime busy, then gives the engine the entries stored meanwhile. */
  private guarded(work: () => void): void {
    this.busy = true;
    try {
      work();
    } finally {
      this.busy = false;
    }
    for (const entry of this.queued.splice(0)) {
      this.feed(entry);
    }
  }

  private write(before: EngineState, result: StepResult, publishNow: boolean): void {
    let phaseId = before.phaseId;
    for (const entry of result.entries) {
      this.append(
        engineLogEntry(this.ports.sessionNowMs(), entry, titleOf(this.definition, phaseId, entry)),
      );
      phaseId = entry.type === "scenarioPhaseEntered" ? entry.payload.toPhaseId : phaseId;
    }
    this.applyEffects(result.effects, publishNow);
  }

  private applyEffects(effects: readonly ScenarioEffect[], publishNow: boolean): void {
    for (const effect of effects) {
      const failure = this.ports.applyPatient(effect);
      if (failure === undefined) {
        this.append(effectLogEntry(this.ports.sessionNowMs(), effect));
      } else {
        this.ports.reportProblem(failure, "the patient refused a command of a phase");
      }
    }
    if (effects.length > 0 && publishNow) {
      this.ports.republishPatient();
    }
  }

  private append(entry: EventLogEntry): void {
    this.remember(this.ports.append(entry));
  }
}

/** The title to add to an entry of the engine, if the run log shows one. */
function titleOf(
  definition: ScenarioDefinition,
  currentPhaseId: string,
  entry: ScenarioEntry,
): EntryTitles {
  const title = titleOfEntry(definition, currentPhaseId, entry);
  return title === undefined ? {} : { toTitle: title };
}
