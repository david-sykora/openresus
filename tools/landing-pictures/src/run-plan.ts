/** A time on the clock of the run, in milliseconds from the start of the run. */
export type RunTimeMs = number;

/** Milliseconds of a time written as minutes and seconds, `at(5, 25)` is 5:25. */
export function at(minutes: number, seconds: number): RunTimeMs {
  return (minutes * 60 + seconds) * 1_000;
}

/** The drugs of the run; the dose is the text the instructor writes. */
export type PlannedDrug = "adrenaline" | "amiodarone";

/** The energies the monitor delivers in the run, in joules (150 J, then 200 J as the monitor offers). */
export type PlannedEnergyJ = 150 | 200;

/** A task of the scenario `als-adult` that the instructor ticks. */
export type PlannedTaskId =
  | "start-cpr"
  | "vascular-access"
  | "continue-cpr"
  | "airway"
  | "analyse-rhythm"
  | "second-shock"
  | "resume-cpr"
  | "prepare-drugs"
  | "third-shock"
  | "adrenaline"
  | "amiodarone"
  | "fourth-shock"
  | "reversible-causes"
  | "pad-position"
  | "review-causes"
  | "second-adrenaline"
  | "confirm-rosc"
  | "abcde"
  | "raise-pressure"
  | "spo2-target"
  | "twelve-lead"
  | "notify-receiving"
  | "structured-handover";

/** An action that needs nothing but its name. */
interface Plain<TKind extends string> {
  readonly kind: TKind;
}

/** A shock from the monitor with the energy it is delivered at. */
interface ShockAction {
  readonly kind: "shock";
  readonly energyJ: PlannedEnergyJ;
}

/** A dose of a drug, with the dose text the instructor writes. */
interface DrugAction {
  readonly kind: "drug";
  readonly drug: PlannedDrug;
  readonly doseText: string;
}

/** A task the instructor ticks. */
interface TaskAction {
  readonly kind: "task";
  readonly taskId: PlannedTaskId;
}

/** A change of the blood pressure that the instructor makes on the run screen. */
interface VitalsAction {
  readonly kind: "vitals";
  readonly systolic: number;
  readonly diastolic: number;
}

/** A transition of the phase that the instructor fires at once, by its index in the list of the phase. */
interface FireAction {
  readonly kind: "fireTransition";
  readonly transitionIndex: number;
}

/** What happens at one moment of the run. */
export type PlannedAction =
  | Plain<"startRun">
  | Plain<"askMode">
  | Plain<"cprOn">
  | Plain<"cprOff">
  | Plain<"ivAccess">
  | Plain<"confirmTransition">
  | Plain<"rejectTransition">
  | Plain<"rosc">
  | Plain<"rhythmCheck">
  | Plain<"endRun">
  | ShockAction
  | DrugAction
  | TaskAction
  | VitalsAction
  | FireAction;

/** One step of the plan: the moment on the clock of the run and what happens. */
export interface PlannedStep {
  readonly atMs: RunTimeMs;
  readonly action: PlannedAction;
}

/** The moments at which the pictures are taken. */
export interface PictureMoments {
  /** `panel-patient`, `panel-devices` and `panel-scenario`: just after the first adrenaline and the amiodarone. */
  readonly panelMs: RunTimeMs;
  /** `panel-debriefing`: after the end of the run. */
  readonly debriefingMs: RunTimeMs;
}

/**
 * The run that the landing page shows, as one ordered plan. The scenario `als-adult` moves
 * from the fourth shock to ROSC by itself in its automatic mode, so the plan runs in the ask mode: a
 * shock leaves a proposal that the instructor confirms. The first is confirmed at 1:20, the second at
 * 3:20 and the third at 5:12, so the phase "after the third shock" is entered a few seconds after the
 * third shock, and the countdown of its time transition and the age of the phase agree with the shock
 * on the screen. Its task "adrenaline" (two minutes from the entry) is on time at 5:27. The fibrillation
 * persists after the fourth shock: at 7:12 the instructor fires the transition to the refractory phase,
 * which replaces the proposal of ROSC. The proposal of the fifth shock is rejected at 9:09, because the
 * team has not seen ROSC. Amiodarone 300 mg follows the third shock and 150 mg the fifth, as an event
 * without a task (the scenario has a task for the first dose only). ROSC is found at the rhythm check at
 * 10:56: CPR stops at 10:58, ROSC is recorded at 11:00 and the instructor fires the transition to ROSC
 * at 11:02. Every task of a phase the run enters is done. `src/scenario-model.test-support.ts` follows
 * the scenario file and finds a command that has nothing to act on and a proposal that stands at a moment
 * of a picture.
 */
export const RUN_PLAN: readonly PlannedStep[] = [
  { atMs: at(0, 0), action: { kind: "startRun" } },
  { atMs: at(0, 1), action: { kind: "askMode" } },
  { atMs: at(0, 10), action: { kind: "cprOn" } },
  { atMs: at(0, 14), action: { kind: "task", taskId: "start-cpr" } },
  { atMs: at(0, 35), action: { kind: "ivAccess" } },
  { atMs: at(0, 38), action: { kind: "task", taskId: "vascular-access" } },
  { atMs: at(0, 50), action: { kind: "task", taskId: "analyse-rhythm" } },
  { atMs: at(1, 5), action: { kind: "shock", energyJ: 150 } },
  { atMs: at(1, 20), action: { kind: "confirmTransition" } },
  { atMs: at(1, 45), action: { kind: "task", taskId: "continue-cpr" } },
  { atMs: at(2, 20), action: { kind: "task", taskId: "airway" } },
  { atMs: at(3, 5), action: { kind: "shock", energyJ: 200 } },
  { atMs: at(3, 12), action: { kind: "task", taskId: "second-shock" } },
  { atMs: at(3, 20), action: { kind: "confirmTransition" } },
  { atMs: at(3, 45), action: { kind: "task", taskId: "resume-cpr" } },
  { atMs: at(4, 20), action: { kind: "task", taskId: "prepare-drugs" } },
  { atMs: at(5, 5), action: { kind: "shock", energyJ: 200 } },
  { atMs: at(5, 9), action: { kind: "task", taskId: "third-shock" } },
  { atMs: at(5, 12), action: { kind: "confirmTransition" } },
  { atMs: at(5, 25), action: { kind: "drug", drug: "adrenaline", doseText: "1 mg" } },
  { atMs: at(5, 27), action: { kind: "task", taskId: "adrenaline" } },
  { atMs: at(5, 30), action: { kind: "drug", drug: "amiodarone", doseText: "300 mg" } },
  { atMs: at(5, 32), action: { kind: "task", taskId: "amiodarone" } },
  { atMs: at(6, 40), action: { kind: "task", taskId: "reversible-causes" } },
  { atMs: at(7, 5), action: { kind: "shock", energyJ: 200 } },
  { atMs: at(7, 9), action: { kind: "task", taskId: "fourth-shock" } },
  { atMs: at(7, 12), action: { kind: "fireTransition", transitionIndex: 2 } },
  { atMs: at(7, 50), action: { kind: "task", taskId: "pad-position" } },
  { atMs: at(8, 20), action: { kind: "task", taskId: "review-causes" } },
  { atMs: at(9, 5), action: { kind: "shock", energyJ: 200 } },
  { atMs: at(9, 9), action: { kind: "rejectTransition" } },
  { atMs: at(9, 25), action: { kind: "drug", drug: "adrenaline", doseText: "1 mg" } },
  { atMs: at(9, 27), action: { kind: "task", taskId: "second-adrenaline" } },
  { atMs: at(9, 30), action: { kind: "drug", drug: "amiodarone", doseText: "150 mg" } },
  { atMs: at(10, 56), action: { kind: "rhythmCheck" } },
  { atMs: at(10, 58), action: { kind: "cprOff" } },
  { atMs: at(11, 0), action: { kind: "rosc" } },
  { atMs: at(11, 2), action: { kind: "fireTransition", transitionIndex: 2 } },
  { atMs: at(11, 30), action: { kind: "task", taskId: "confirm-rosc" } },
  { atMs: at(12, 20), action: { kind: "task", taskId: "abcde" } },
  { atMs: at(13, 0), action: { kind: "vitals", systolic: 105, diastolic: 65 } },
  { atMs: at(13, 10), action: { kind: "task", taskId: "raise-pressure" } },
  { atMs: at(13, 20), action: { kind: "confirmTransition" } },
  { atMs: at(13, 50), action: { kind: "task", taskId: "spo2-target" } },
  { atMs: at(14, 20), action: { kind: "task", taskId: "twelve-lead" } },
  { atMs: at(14, 40), action: { kind: "task", taskId: "notify-receiving" } },
  { atMs: at(14, 50), action: { kind: "confirmTransition" } },
  { atMs: at(15, 0), action: { kind: "task", taskId: "structured-handover" } },
  { atMs: at(15, 10), action: { kind: "endRun" } },
];

/** Where the pictures are taken. */
export const PICTURE_MOMENTS: PictureMoments = {
  panelMs: at(5, 40),
  debriefingMs: at(15, 20),
};

/** The moments of the steps of one kind, in order. */
export function timesOf(
  plan: readonly PlannedStep[],
  kind: PlannedAction["kind"],
): readonly RunTimeMs[] {
  return plan.filter((step) => step.action.kind === kind).map((step) => step.atMs);
}

/** The moments at which `drug` is given, in order. */
export function drugTimes(plan: readonly PlannedStep[], drug: PlannedDrug): readonly RunTimeMs[] {
  return plan.flatMap((step) =>
    step.action.kind === "drug" && step.action.drug === drug ? [step.atMs] : [],
  );
}

/** One dose of a drug in the plan. */
export interface PlannedDose {
  readonly atMs: RunTimeMs;
  readonly doseText: string;
}

/** The doses of `drug`, in order, with the dose text the instructor writes. */
export function drugDoses(plan: readonly PlannedStep[], drug: PlannedDrug): readonly PlannedDose[] {
  return plan.flatMap((step) =>
    step.action.kind === "drug" && step.action.drug === drug
      ? [{ atMs: step.atMs, doseText: step.action.doseText }]
      : [],
  );
}
