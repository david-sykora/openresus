import { hemodynamicsPresetId, withoutHeartRate } from "@openresus/physiology";
import type { PatientCommand, RhythmCatalogue } from "@openresus/physiology";
import type { AckFailure, RhythmCategory, ShockOutcome } from "@openresus/protocol";

import { rejection } from "../realtime/ack.js";

interface SetRhythmTag {
  readonly type: "setRhythm";
}

type SetRhythmCommand = Extract<PatientCommand, SetRhythmTag>;

interface ApplyPresetTag {
  readonly type: "applyPreset";
}

type ApplyPresetCommand = Extract<PatientCommand, ApplyPresetTag>;

interface SetHemodynamicsTag {
  readonly type: "setHemodynamics";
}

type SetHemodynamicsCommand = Extract<PatientCommand, SetHemodynamicsTag>;

function checkRhythm(
  catalogue: RhythmCatalogue,
  command: SetRhythmCommand,
): AckFailure | undefined {
  const rhythm = catalogue.rhythm(command.rhythmId);
  if (rhythm === undefined) {
    return rejection("notFound", "Unknown rhythm");
  }
  if (!rhythm.selectable) {
    return rejection("invalidPayload", "This rhythm cannot be selected");
  }
  const { rateRange } = rhythm;
  const { rateBpm } = command;
  if (
    rateBpm !== undefined &&
    rateRange !== null &&
    (rateBpm < rateRange.minBpm || rateBpm > rateRange.maxBpm)
  ) {
    return rejection("invalidPayload", "The rate is outside the range of this rhythm");
  }
  return undefined;
}

function checkPreset(
  catalogue: RhythmCatalogue,
  command: ApplyPresetCommand,
): AckFailure | undefined {
  const preset = catalogue.preset(command.presetId);
  if (preset === undefined) {
    return rejection("notFound", "Unknown preset");
  }
  return command.vitalsOnly === true && Object.keys(withoutHeartRate(preset.vitals)).length === 0
    ? rejection("invalidPayload", "This preset has no vitals to apply")
    : undefined;
}

function checkHemodynamics(
  catalogue: RhythmCatalogue,
  command: SetHemodynamicsCommand,
): AckFailure | undefined {
  return checkPreset(catalogue, {
    type: "applyPreset",
    presetId: hemodynamicsPresetId(command.value),
    transitionMs: command.transitionMs,
    vitalsOnly: true,
  });
}

interface SetFlagsTag {
  readonly type: "setFlags";
}

function checkFlags(
  command: Extract<PatientCommand, SetFlagsTag>,
  rhythmCategory: RhythmCategory,
): AckFailure | undefined {
  return command.flags.forceMeasurable === true && rhythmCategory !== "perfusing"
    ? rejection("conflict", "Only a perfusing rhythm can be forced measurable")
    : undefined;
}

/**
 * Checks an instructor command against the catalogue before the patient model
 * sees it, so a refused command changes nothing. The messages are fixed text:
 * they never echo what the instructor sent.
 *
 * - `setRhythm` with a rhythm the catalogue does not have: `notFound`.
 * - `setRhythm` with a rhythm that is not selectable (generated rhythms such as `paced`), or
 *   with a rate outside the rhythm's range (only checked for a rhythm that has a range):
 *   `invalidPayload`.
 * - `applyPreset` with a preset the catalogue does not have: `notFound`.
 * - `applyPreset` with `vitalsOnly` for a preset without vitals besides the heart rate:
 *   `invalidPayload`.
 * - `setHemodynamics` is checked as the `applyPreset` with `vitalsOnly` of its preset (`normal` or
 *   `rosc`): a catalogue without the preset is `notFound`.
 * - `setFlags` with `forceMeasurable: true` while the rhythm is not perfusing: `conflict`.
 * - `setPacingResponse` is not checked here: the schema holds its bounds and the patient has no
 *   state it conflicts with.
 * - `setEcgPathology` is not checked here either: the schema holds all its rules, so a
 *   broken value never gets this far.
 *
 * @param catalogue - The rhythm and preset catalogue.
 * @param command - A validated command that changes the patient.
 * @param rhythmCategory - The category of the rhythm the patient has now.
 * @returns The failure to send, or `undefined` when the command may be applied.
 */
export function rejectPatientCommand(
  catalogue: RhythmCatalogue,
  command: PatientCommand,
  rhythmCategory: RhythmCategory,
): AckFailure | undefined {
  switch (command.type) {
    case "setRhythm":
      return checkRhythm(catalogue, command);
    case "applyPreset":
      return checkPreset(catalogue, command);
    case "setHemodynamics":
      return checkHemodynamics(catalogue, command);
    case "setFlags":
      return checkFlags(command, rhythmCategory);
    case "setVitals":
    case "setAttachment":
    case "setPacingResponse":
    case "setEcgPathology":
      return undefined;
  }
}

/**
 * Checks the outcome of `setNextShockOutcome` against the catalogue, with the rules the command
 * that would apply it has: `unchanged` and `null` always pass; a rhythm is checked as by
 * `setRhythm`, a preset as by `applyPreset`.
 *
 * - An unknown rhythm or preset: `notFound`.
 * - A rhythm that is not selectable, or a rate outside the rhythm's range: `invalidPayload`.
 *
 * @param catalogue - The rhythm and preset catalogue.
 * @param outcome - The outcome to arm, or `null` to disarm.
 * @returns The failure to send, or `undefined` when the outcome may be armed.
 */
export function rejectShockOutcome(
  catalogue: RhythmCatalogue,
  outcome: ShockOutcome | null,
): AckFailure | undefined {
  if (outcome?.kind === "rhythm") {
    return checkRhythm(catalogue, {
      type: "setRhythm",
      rhythmId: outcome.rhythmId,
      ...(outcome.rateBpm === undefined ? {} : { rateBpm: outcome.rateBpm }),
      keepVitals: true,
    });
  }
  if (outcome?.kind === "preset") {
    return checkPreset(catalogue, {
      type: "applyPreset",
      presetId: outcome.presetId,
      transitionMs: 0,
    });
  }
  return undefined;
}
