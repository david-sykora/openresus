import type {
  Attachments,
  EcgPathology,
  InstructorCommand,
  PartialNumericVitals,
  RhythmId,
  SessionTimeMs,
  SwitchAttachment,
} from "@openresus/protocol";

import { sessionTimeNow } from "./context.js";
import { hemodynamicsPresetId } from "./hemodynamics.js";
import { changePacingResponse } from "./pacing-response.js";
import { PhysiologyError } from "./physiology-error.js";
import { followHeartRate, followedRate, followsHeartRate } from "./rhythm-rate.js";
import { createRhythm, rhythmVitals } from "./rhythm.js";
import { stepVitals } from "./vital-steps.js";
import { DEFAULT_EASING, evaluateVital, immediateTransition, retarget } from "./vital-target.js";
import { completeVitals, deriveMean, withoutHeartRate, zipVitals } from "./vital-values.js";

import type { FlagChanges, PresetDefinition, RhythmDefinition } from "./catalogue.js";
import type { PatientContext } from "./context.js";
import type { PatientState, StateFlags } from "./patient-state.js";
import type { TransitionSpec } from "./vital-target.js";

/** Marks a command type in {@link Extract}. */
interface CommandTag<TType extends string> {
  readonly type: TType;
}

/** The `setAttachment` command (an attached or not attachment, or the ECG leads). */
type SetAttachmentCommand = Extract<InstructorCommand, CommandTag<"setAttachment">>;

/** The instructor commands that change the patient model. */
export type PatientCommand = Extract<
  InstructorCommand,
  CommandTag<
    | "setRhythm"
    | "setVitals"
    | "applyPreset"
    | "setAttachment"
    | "setFlags"
    | "setPacingResponse"
    | "setEcgPathology"
    | "setHemodynamics"
  >
>;

/** Largest seed of a rhythm (unsigned 32-bit integer). */
const MAX_SEED = 0xff_ff_ff_ff;

/** What changing the rhythm needs: the target rhythm and how to treat the vitals. */
interface RhythmChange {
  readonly rhythmId: RhythmId;
  readonly rateBpm?: number | undefined;
  readonly amplitudeMv?: number | undefined;
  readonly keepVitals?: boolean | undefined;
}

function retargetVitals(
  state: PatientState,
  changes: PartialNumericVitals,
  transition: TransitionSpec,
): PatientState {
  return {
    ...state,
    vitals: zipVitals(state.vitals, completeVitals(deriveMean(changes)), (target, value) =>
      value === undefined ? target : retarget(target, value, transition),
    ),
  };
}

/**
 * Moves the vitals to the given values. A new heart rate also moves the rate of a perfusing
 * rhythm with a rate range, over the same transition (SR-10).
 */
function retargetFollowingRate(
  state: PatientState,
  changes: PartialNumericVitals,
  transition: TransitionSpec,
  context: PatientContext,
): PatientState {
  const moved = retargetVitals(state, changes, transition);
  return changes.hr === undefined
    ? moved
    : followHeartRate(moved, changes.hr, transition, context.catalogue.rhythm(state.rhythm.id));
}

/**
 * The rate a `setRhythm` that keeps the vitals gives a rhythm whose rate follows the heart
 * rate: the commanded rate, or else the heart rate now, rounded and held inside the bounds of the
 * protocol (RP-06).
 */
function rateKeepingVitals(
  state: PatientState,
  definition: RhythmDefinition,
  commanded: number | undefined,
  atMs: SessionTimeMs,
): number | undefined {
  if (!followsHeartRate(definition)) {
    return commanded;
  }
  return commanded ?? followedRate(evaluateVital(state.vitals.hr, atMs));
}

/**
 * Switches the rhythm. With `heartRateFollows` (a `setRhythm` command that keeps the vitals) a
 * perfusing rhythm with a rate range runs at the commanded rate, or at the heart rate held
 * inside the range, and the heart rate becomes that rate; every other vital stays (SR-10).
 */
function changeRhythm(
  state: PatientState,
  change: RhythmChange,
  context: PatientContext,
  atMs: SessionTimeMs,
  heartRateFollows: boolean,
): PatientState {
  const definition = context.catalogue.rhythm(change.rhythmId);
  if (definition === undefined) {
    throw new PhysiologyError("UNKNOWN_RHYTHM", `The catalogue has no rhythm '${change.rhythmId}'`);
  }
  // A new stream per command: `fork` does not advance the generator, so the command's number tells the seeds apart.
  const seed = context.rng
    .fork("rhythm")
    .fork(String(state.seq + 1))
    .int(0, MAX_SEED);
  const keeping = change.keepVitals === true;
  const rateBpm =
    keeping && heartRateFollows
      ? rateKeepingVitals(state, definition, change.rateBpm, atMs)
      : change.rateBpm;
  const rhythm = createRhythm(definition, { ...change, rateBpm }, seed, atMs);
  // A rate that was still moving belongs to the old rhythm.
  // Another rhythm starts without the mechanical capture that was switched on during an arrest (PM-03).
  const arrestMechanicalCapture = rhythm.id === state.rhythm.id && state.arrestMechanicalCapture;
  const next: PatientState = { ...state, rhythm, rateFollow: null, arrestMechanicalCapture };
  const immediate = immediateTransition(atMs);
  if (!keeping) {
    return retargetVitals(next, rhythmVitals(definition, rhythm), immediate);
  }
  const followed = heartRateFollows && followsHeartRate(definition);
  return followed && rhythm.rateBpm !== null
    ? retargetFollowingRate(next, { hr: rhythm.rateBpm }, immediate, context)
    : next;
}

/**
 * Sets a hemodynamic state: the vitals of its preset move over the transition, without the heart
 * rate, as `applyPreset` with `vitalsOnly` does, and the state is kept (RP-05).
 */
function setHemodynamics(
  state: PatientState,
  command: Extract<PatientCommand, CommandTag<"setHemodynamics">>,
  context: PatientContext,
  atMs: SessionTimeMs,
): PatientState {
  const moved = applyPreset(
    state,
    {
      type: "applyPreset",
      presetId: hemodynamicsPresetId(command.value),
      transitionMs: command.transitionMs,
      vitalsOnly: true,
    },
    context,
    atMs,
  );
  return { ...moved, hemodynamics: command.value };
}

function changeFlags(flags: StateFlags, changes: FlagChanges): StateFlags {
  return {
    ...flags,
    cprInProgress: changes.cprInProgress ?? flags.cprInProgress,
    motion: changes.motion ?? flags.motion,
    ecgNoise: changes.ecgNoise ?? flags.ecgNoise,
    forceMeasurable: changes.forceMeasurable ?? flags.forceMeasurable,
  };
}

/**
 * Moves only the vitals of a preset, without its heart rate, over the transition: the rhythm, the
 * rate, the relative steps and the flags stay (US-01).
 */
function applyPresetVitalsOnly(
  state: PatientState,
  preset: PresetDefinition,
  transitionMs: number,
  atMs: SessionTimeMs,
): PatientState {
  const vitals = withoutHeartRate(preset.vitals);
  if (Object.keys(vitals).length === 0) {
    throw new PhysiologyError(
      "PRESET_WITHOUT_VITALS",
      `The preset '${preset.id}' has no vitals besides the heart rate`,
    );
  }
  return retargetVitals(state, vitals, {
    startMs: atMs,
    durationMs: transitionMs,
    easing: preset.easing ?? DEFAULT_EASING,
  });
}

function applyPreset(
  state: PatientState,
  command: Extract<PatientCommand, CommandTag<"applyPreset">>,
  context: PatientContext,
  atMs: SessionTimeMs,
): PatientState {
  const preset = context.catalogue.preset(command.presetId);
  if (preset === undefined) {
    throw new PhysiologyError(
      "UNKNOWN_PRESET",
      `The catalogue has no preset '${command.presetId}'`,
    );
  }
  if (command.vitalsOnly === true) {
    return applyPresetVitalsOnly(state, preset, command.transitionMs, atMs);
  }
  // The preset states its own vitals, so the rhythm's default vitals do not apply first.
  const withRhythm =
    preset.rhythmId === undefined
      ? state
      : changeRhythm(
          state,
          { rhythmId: preset.rhythmId, rateBpm: preset.rateBpm, keepVitals: true },
          context,
          atMs,
          false,
        );
  const transition: TransitionSpec = {
    startMs: atMs,
    durationMs: command.transitionMs,
    easing: preset.easing ?? DEFAULT_EASING,
  };
  const moved = retargetVitals(withRhythm, preset.vitals, transition);
  // The steps are relative to where the vitals are heading after the preset's own vitals.
  const withVitals =
    preset.vitalSteps === undefined
      ? moved
      : retargetFollowingRate(
          moved,
          stepVitals(moved.vitals, preset.vitalSteps),
          transition,
          context,
        );
  return { ...withVitals, flags: changeFlags(withVitals.flags, preset.flags ?? {}) };
}

function setSwitchAttachment(
  attachments: Attachments,
  name: SwitchAttachment,
  value: boolean,
): Attachments {
  switch (name) {
    case "pads":
      return { ...attachments, pads: value };
    case "spo2Probe":
      return { ...attachments, spo2Probe: value };
    case "nibpCuff":
      return { ...attachments, nibpCuff: value };
    case "co2Line":
      return { ...attachments, co2Line: value };
    case "tempProbe":
      return { ...attachments, tempProbe: value };
  }
}

function changeAttachment(attachments: Attachments, command: SetAttachmentCommand): Attachments {
  if (command.attachment === "ecgLeads") {
    return { ...attachments, ecgLeads: { set: command.value.set, off: [...command.value.off] } };
  }
  return setSwitchAttachment(attachments, command.attachment, command.value);
}

/**
 * The pathology a `setEcgPathology` command sets: the command's value at once, from `atMs`, with the
 * value before it kept as `previous` (also when both are equal, PX-05).
 */
function changeEcgPathology(
  current: EcgPathology,
  command: Extract<PatientCommand, CommandTag<"setEcgPathology">>,
  atMs: SessionTimeMs,
): EcgPathology {
  return {
    preset: command.preset,
    stMm: command.stMm,
    stage: command.stage,
    sinceMs: atMs,
    previous: { preset: current.preset, stMm: current.stMm, stage: current.stage },
  };
}

/** A `setRhythm`: a rhythm that is not perfusing also takes the hemodynamic state back to unset (RP-05). */
function changeSetRhythm(
  state: PatientState,
  command: Extract<PatientCommand, CommandTag<"setRhythm">>,
  context: PatientContext,
  atMs: SessionTimeMs,
): PatientState {
  const changed = changeRhythm(state, command, context, atMs, true);
  return changed.rhythm.category === "perfusing" ? changed : { ...changed, hemodynamics: null };
}

function applyChange(
  state: PatientState,
  command: PatientCommand,
  context: PatientContext,
  atMs: SessionTimeMs,
): PatientState {
  switch (command.type) {
    case "setRhythm":
      return changeSetRhythm(state, command, context, atMs);
    case "setVitals":
      return retargetFollowingRate(
        state,
        command.vitals,
        { startMs: atMs, durationMs: command.transitionMs, easing: DEFAULT_EASING },
        context,
      );
    case "applyPreset":
      return applyPreset(state, command, context, atMs);
    case "setAttachment":
      return { ...state, attachments: changeAttachment(state.attachments, command) };
    case "setFlags":
      return { ...state, flags: changeFlags(state.flags, command.flags) };
    case "setPacingResponse":
      return changePacingResponse(state, command);
    case "setEcgPathology":
      return { ...state, ecgPathology: changeEcgPathology(state.ecgPathology, command, atMs) };
    case "setHemodynamics":
      return setHemodynamics(state, command, context, atMs);
  }
}

/**
 * Applies an instructor command to the patient. The state is not changed; the
 * new state has `seq` + 1. The command's time is the context clock's session
 * time.
 *
 * - `setRhythm`: the rhythm starts now with a seed from the `rhythm` fork of
 *   the context's generator (a different seed for every command, the same one
 *   for the same state and generator). Unless `keepVitals` is `true`, the
 *   rhythm's default vitals apply at once, with `hr` following the rate. With
 *   `keepVitals: true` a perfusing rhythm with a rate range runs at `rateBpm`
 *   or at the current `hr` held inside the range, and `hr` becomes that rate.
 * - `setVitals`: each given vital moves from its current value to the new one
 *   over `transitionMs` (linear); 0 changes it at once. A new `hr` also moves
 *   the rate of a perfusing rhythm with a rate range (`updateRhythmRate`).
 * - `applyPreset`: switches to the preset's rhythm (keeping the vitals), moves
 *   the preset's vitals over `transitionMs`, moves them by the preset's
 *   relative steps from the value they head to (a step of `hr` also moves the
 *   rhythm rate like `setVitals`), and sets its flags.
 *   With `vitalsOnly` it moves only the preset's vitals without the heart rate: the rhythm, the
 *   rate, the steps and the flags stay (a preset without vitals is `PRESET_WITHOUT_VITALS`).
 * - `setHemodynamics`: moves the vitals of the preset `normal` (`stable`) or `rosc` (`unstable`)
 *   over `transitionMs`, without the heart rate (the rhythm, the rate, the steps and the flags stay),
 *   and keeps the state as `hemodynamics`. A `setRhythm` to a rhythm that is not perfusing sets
 *   `hemodynamics` back to `null` (RP-05).
 * - `setAttachment`, `setFlags`: change the attachments or flags at once.
 * - `setPacingResponse`: replaces the given fields of the pacing response and keeps the others,
 *   at once and without a trend; the capture decision and the pulse rule use them from the next
 *   snapshot on (PM-06).
 * - `setEcgPathology`: sets the pathology at once (no trend) with the command's time as `sinceMs`
 *   and the pathology before it as `previous`, also when they are equal; no other command changes
 *   it, a rhythm change included (PX-05).
 *
 * @param state - The current patient state.
 * @param command - A command validated at the boundary.
 * @param context - Catalogue, session clock and generator.
 * @returns The new state.
 * @throws {PhysiologyError} `UNKNOWN_RHYTHM` or `UNKNOWN_PRESET` for a key the
 *   catalogue does not have, `PRESET_WITHOUT_VITALS` for `vitalsOnly` with a preset that has only a
 *   heart rate or no vitals (the state is then unchanged); `INVALID_TIME` for a
 *   clock that is not at a session time.
 */
export function applyCommand(
  state: PatientState,
  command: PatientCommand,
  context: PatientContext,
): PatientState {
  const atMs = sessionTimeNow(context);
  return { ...applyChange(state, command, context, atMs), seq: state.seq + 1 };
}
