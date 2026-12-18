import { isChoiceValid } from "../monitoring/ecg-leads.js";
import { pacerAlarmFactsOf } from "../pacer/pacer-alarm-facts.js";
import { pacerStatusOf } from "../pacer/pacer-conditions.js";
import { pacerFactsOf } from "../pacer/pacer-facts.js";
import { alarmResetOfferedIn } from "./alarm-selectors.js";
import { sourcesOf } from "./ecg-look.js";

import type { PacerAlarmFact } from "../pacer/pacer-alarm-facts.js";
import type { PacerStatusKey } from "../pacer/pacer-conditions.js";
import type { PacerFacts } from "../pacer/pacer-facts.js";
import type { PacerConditions, PacerMode } from "../pacer/pacer-model.js";
import type { PacerInput } from "../pacer/pacer-pulses.js";
import type { MachineContext } from "./context.js";

/** The part of the context the pacer conditions read. */
type ConditionsContext = Pick<MachineContext, "patient" | "therapyCable" | "traineeSettings">;

/**
 * The conditions of the pacer from the world (D3-PAC-010 to D3-PAC-012): the pads cable plugged in
 * (`therapyCable`, MD-9), the pads on the patient, and a valid cable ECG, which is the lead shown in
 * `wave1` with none of its electrodes off (09 "Conventions", D3-ECG-004).
 *
 * @param context - The context of the machine.
 * @returns The conditions.
 */
export function pacerConditionsOf(context: ConditionsContext): PacerConditions {
  return {
    cable: context.therapyCable,
    pads: context.patient?.attachments.pads === true,
    ecgValid: isChoiceValid(
      context.traineeSettings.ecg.ecg1,
      sourcesOf(context.patient, context.therapyCable),
    ),
  };
}

/**
 * What a pulse reads of the world (D3-PAC-037, D3-PAC-057): the clock time and the capture flag of
 * the latest snapshot. The device reads no threshold.
 *
 * @param context - The context of the machine.
 * @returns The input.
 */
export function pacerInputOf(context: Pick<MachineContext, "clock" | "patient">): PacerInput {
  return {
    nowMs: context.clock.now(),
    captured: context.patient?.flags.pacingCaptured === true,
  };
}

/**
 * The facts of the pacer, or `undefined` outside Pacer mode.
 *
 * @param context - The context of the machine.
 * @returns The facts.
 */
export function pacerFactsOfContext(context: MachineContext): PacerFacts | undefined {
  const { pacer } = context;
  return pacer === undefined ? undefined : pacerFactsOf(pacer, alarmResetOfferedIn(context));
}

/**
 * The status text of the pacer window, or `undefined` for the empty status and outside Pacer mode
 * (D3-PAC-010 to D3-PAC-015).
 *
 * @param context - The context of the machine.
 * @returns The key of the status text.
 */
export function pacerStatusKeyOf(
  context: Pick<MachineContext, "pacer">,
): PacerStatusKey | undefined {
  return context.pacer === undefined ? undefined : pacerStatusOf(context.pacer);
}

/**
 * The pacer alarm conditions that hold now, oldest first. The alarm system reads them only through
 * this selector and maps each id to its alarm definition; nothing holds outside Pacer mode
 * (D3-PAC-007, D3-PAC-049).
 *
 * @param context - The context of the machine.
 * @returns The facts.
 */
export function pacerAlarmFactsIn(
  context: Pick<MachineContext, "pacer">,
): readonly PacerAlarmFact[] {
  return context.pacer === undefined ? [] : pacerAlarmFactsOf(context.pacer);
}

/**
 * Whether the pacer `ECG Lead Off` holds: it makes the lead-off alarm class C (D3-ALM-089). The
 * facts exist in Pacer mode only.
 *
 * @param context - The context of the machine.
 * @returns `true` while the pacer stopped for the lost cable ECG and the cause holds.
 */
export function pacerLeadOffIn(context: Pick<MachineContext, "mode" | "pacer">): boolean {
  return (
    context.mode === "pacer" &&
    pacerAlarmFactsIn(context).some((fact) => fact.id === "pacerEcgLeadOff")
  );
}

/** The pacer as the status reports it (D3-PAC-056). */
export interface PacerStatusField {
  readonly on: boolean;
  readonly rateBpm: number;
  readonly currentMa: number;
  readonly mode: PacerMode;
  readonly paused: boolean;
  readonly pauseKind?: "quarterRate";
}

/** The part of the status that the pacer fills. */
export interface PacerStatusPart {
  readonly pacer: PacerStatusField;
}

/**
 * The status field `pacer` (D3-PAC-056, MD-14): in Pacer mode the pacing, the set rate and output,
 * the pacer mode and the `4:1` hold (`paused: true` with `pauseKind: "quarterRate"`); in every
 * other mode of a powered device pacing is off with the values the next entry starts from (OQ-2467).
 *
 * @param context - The context of the machine.
 * @returns The field.
 */
export function pacerStatusPartOf(context: MachineContext): PacerStatusPart {
  const { pacer } = context;
  if (pacer === undefined) {
    const { rate, output, defaultMode } = context.profile.pacer;
    return {
      pacer: { on: false, rateBpm: rate, currentMa: output, mode: defaultMode, paused: false },
    };
  }
  return {
    pacer: {
      on: pacer.running,
      rateBpm: pacer.rate,
      currentMa: pacer.output,
      mode: pacer.mode,
      paused: pacer.held,
      ...(pacer.held ? { pauseKind: "quarterRate" as const } : {}),
    },
  };
}
