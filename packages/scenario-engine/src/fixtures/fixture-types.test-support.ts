import type { ScenarioCommand, TickVitals } from "../engine-types.js";

/** Time passes; the vitals of the patient are those given (none when absent). */
export interface TickStep {
  readonly kind: "tick";
  readonly atMs: number;
  readonly vitals?: TickVitals;
}

/** A shock of a device. */
export interface ShockStep {
  readonly kind: "shock";
  readonly atMs: number;
  readonly energyJ: number;
  readonly synchronized?: boolean;
}

/** A mark by hand that a task is done. */
export interface MarkStep {
  readonly kind: "mark";
  readonly atMs: number;
  readonly task: string;
}

/** Sync of the device was switched on or off. */
export interface SyncStep {
  readonly kind: "sync";
  readonly atMs: number;
  readonly on: boolean;
}

/** The device acquired a 12-lead record. */
export interface TwelveLeadStep {
  readonly kind: "twelveLead";
  readonly atMs: number;
}

/** An instructor command to the scenario. */
export interface CommandStep {
  readonly kind: "command";
  readonly atMs: number;
  readonly command: ScenarioCommand;
}

/** One step of a fixture run: a device action, a mark, a command or the passing of time. */
export type FixtureStep = TickStep | ShockStep | MarkStep | SyncStep | TwelveLeadStep | CommandStep;

/** Where a fixture run ends. */
export interface FixtureEnd {
  readonly phaseId: string;
  readonly status: "running" | "ended";
  readonly endCause: "finished" | "stopped" | null;
}

/**
 * A recorded run of a team through a built-in scenario: the device actions and marks with
 * the simulation time they happen at, the phases the scenario must pass through and where it ends.
 */
export interface FixtureRun {
  readonly scenarioId: string;
  readonly name: "good team" | "struggling team";
  readonly steps: readonly FixtureStep[];
  /** The ids of the phases entered, in order, the first phase included. */
  readonly phasePath: readonly string[];
  readonly end: FixtureEnd;
}
