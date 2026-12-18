import type { ScenarioDefinition } from "@openresus/scenario-engine";

import { timesOf } from "./run-plan.js";
import { PANEL_PHASE_ID } from "./scenes.js";

import type { PlannedStep, RunTimeMs } from "./run-plan.js";

/** What the tool reads of the patient at the moment of a picture (the latest snapshot of the session). */
export interface PatientFacts {
  readonly rhythmId: string;
  readonly hr: number | null;
  readonly spo2: number | null;
  readonly etco2: number | null;
  readonly rr: number | null;
  readonly systolic: number | null;
  readonly diastolic: number | null;
  readonly cprInProgress: boolean;
}

/** One entry of the log of the scenario, in the order of the log. */
export interface ScenarioLogFact {
  readonly kind: "phaseEntered" | "proposed" | "dismissed";
  readonly phaseId: string;
}

/** How far a vital may be from the value of the scenario, as the patient model trends it. */
const VITAL_TOLERANCE = 1;

function differs(actual: number | null, wanted: number | undefined): boolean {
  return wanted !== undefined && (actual === null || Math.abs(actual - wanted) > VITAL_TOLERANCE);
}

/**
 * The patient of the four device pictures must be the patient of the first phase of the scenario: its
 * rhythm, rate and vitals, and not the sinus 80 of an unset patient.
 *
 * @returns One text per difference; none when the patient is right.
 */
export function devicePatientViolations(
  patient: PatientFacts,
  scenario: ScenarioDefinition,
): readonly string[] {
  const wanted = scenario.phases.at(0)?.patient;
  if (wanted === undefined) {
    return [`the scenario ${scenario.id} has no first phase`];
  }
  const vitals = wanted.vitals;
  const compared: readonly (readonly [string, number | null, number | undefined])[] = [
    ["the heart rate", patient.hr, wanted.rateBpm],
    ["SpO2", patient.spo2, vitals?.spo2],
    ["EtCO2", patient.etco2, vitals?.etco2],
    ["the respiratory rate", patient.rr, vitals?.rr],
    ["the systolic pressure", patient.systolic, vitals?.systolic],
    ["the diastolic pressure", patient.diastolic, vitals?.diastolic],
  ];
  const wrongRhythm =
    patient.rhythmId === wanted.rhythmId
      ? []
      : [`the rhythm is ${patient.rhythmId}, the scenario has ${wanted.rhythmId}`];
  const wrongVitals = compared
    .filter(([, actual, value]) => differs(actual, value))
    .map(
      ([name, actual, value]) => `${name} is ${String(actual)}, the scenario has ${String(value)}`,
    );
  return [...wrongRhythm, ...wrongVitals];
}

/** The phase the log has entered last, `undefined` before the first entry. */
export function currentPhaseOf(log: readonly ScenarioLogFact[]): string | undefined {
  return log.findLast((entry) => entry.kind === "phaseEntered")?.phaseId;
}

/** Whether a proposal is open: the last entry among proposals, dismissals and phase entries is a proposal. */
export function proposalOpenIn(log: readonly ScenarioLogFact[]): boolean {
  return log.at(-1)?.kind === "proposed";
}

/**
 * The panel pictures show the run at 5:40: the patient in coarse ventricular fibrillation (the
 * rhythm of the phase) with CPR running, the phase after the third shock, and no proposal that
 * stands.
 *
 * @returns One text per difference; none when the run is where the pictures need it.
 */
export function panelMomentViolations(
  patient: PatientFacts,
  log: readonly ScenarioLogFact[],
  scenario: ScenarioDefinition,
): readonly string[] {
  const phase = scenario.phases.find((candidate) => candidate.id === PANEL_PHASE_ID);
  const violations: string[] = [];
  if (phase === undefined) {
    return [`the scenario ${scenario.id} has no phase ${PANEL_PHASE_ID}`];
  }
  if (currentPhaseOf(log) !== PANEL_PHASE_ID) {
    violations.push(
      `the phase is ${String(currentPhaseOf(log))}, the pictures need ${PANEL_PHASE_ID}`,
    );
  }
  if (patient.rhythmId !== phase.patient.rhythmId) {
    violations.push(`the rhythm is ${patient.rhythmId}, the phase has ${phase.patient.rhythmId}`);
  }
  if (!patient.cprInProgress) {
    violations.push("CPR is not running");
  }
  if (proposalOpenIn(log)) {
    violations.push("a proposal of the scenario stands");
  }
  return violations;
}

/** The key tiles of the debriefing. */
export const KEY_TILE_IDS = [
  "cpr",
  "firstShock",
  "adrenaline",
  "shocks",
  "rosc",
  "runLength",
] as const;

/** The key tasks of `als-adult` that the debriefing shows as tiles. */
export const TASK_TILE_IDS = ["task:first-shock", "task:adrenaline", "task:twelve-lead"] as const;

function clock(ms: RunTimeMs): string {
  const seconds = Math.round(ms / 1000);
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")}`;
}

/** What each key tile must contain, from the plan: the time or the number it shows. */
export function expectedTileValues(plan: readonly PlannedStep[]): ReadonlyMap<string, string> {
  const first = (kind: PlannedStep["action"]["kind"]): RunTimeMs => timesOf(plan, kind).at(0) ?? 0;
  const adrenaline = plan.find(
    (step) => step.action.kind === "drug" && step.action.drug === "adrenaline",
  );
  return new Map([
    ["cpr", clock(first("cprOn"))],
    ["firstShock", clock(first("shock"))],
    ["adrenaline", clock(adrenaline?.atMs ?? 0)],
    ["shocks", String(timesOf(plan, "shock").length)],
    ["rosc", clock(first("rosc"))],
  ]);
}

/** Words a tile uses for a time that is missing or a task that was not done, in English, Czech and Ukrainian. */
const MISSING_WORDS = /not yet|not done|zatím ne|neprovedeno|nesplněno|ще ні|не виконано/iu;

/**
 * The debriefing picture is taken at the end of the run with every key time filled: no tile says
 * "not yet" or "not done", each shows the value of the plan, and the log holds no removed device.
 *
 * @param tiles - The text of each tile by its id (the key tiles and the key tasks), one line for the
 *   label, the value and the detail, as the page gives them.
 * @param removedDevices - How many `removeDevice` entries the log has.
 * @param plan - The plan the run played.
 */
export function debriefingViolations(
  tiles: ReadonlyMap<string, string>,
  removedDevices: number,
  plan: readonly PlannedStep[],
): readonly string[] {
  const violations: string[] = [];
  for (const id of [...KEY_TILE_IDS, ...TASK_TILE_IDS]) {
    const text = tiles.get(id);
    if (text === undefined) {
      violations.push(`the tile ${id} is missing`);
    } else if (MISSING_WORDS.test(text)) {
      violations.push(`the tile ${id} says that something is missing: ${text}`);
    }
  }
  for (const [id, value] of expectedTileValues(plan)) {
    // The value is a line of the tile of its own ("5", "11:00"), not a part of another line: the
    // energies of the shocks contain a 5 too.
    const lines = (tiles.get(id) ?? "").split("\n").map((line) => line.trim());
    if (!lines.includes(value)) {
      violations.push(`the tile ${id} does not show ${value}: ${String(tiles.get(id))}`);
    }
  }
  if (removedDevices > 0) {
    violations.push(`the log has ${String(removedDevices)} removed devices`);
  }
  return violations;
}
