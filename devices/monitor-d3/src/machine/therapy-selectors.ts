import { aedEnergyOf } from "../aed/aed-model.js";
import { therapyFactsOf } from "../therapy/therapy-facts.js";
import { alarmResetOfferedIn } from "./alarm-selectors.js";

import type { ManualEnergyJ } from "../therapy/energy-list.js";
import type { TherapyFacts } from "../therapy/therapy-facts.js";
import type { SyncState, TherapyInput } from "../therapy/therapy-model.js";
import type { MachineContext } from "./context.js";

/**
 * What a step of the therapy reads outside its state (D3-SET-450 to D3-SET-460, D3-SET-490): the
 * profile in force, the category of the trainee settings, the pads cable, the pads and the contact
 * impedance, which applies at once (D3-SET-002).
 *
 * @param context - The context of the machine.
 * @returns The input.
 */
export function therapyInputOf(context: MachineContext): TherapyInput {
  const { manual } = context.profile;
  return {
    category: context.traineeSettings.category,
    defaultEnergyAdu: manual.defaultEnergyAdu,
    defaultEnergyPed: manual.defaultEnergyPed,
    autoDisarmS: manual.autoDisarmS,
    chargeToneVolume: manual.chargeToneVolume,
    syncAfterShock: manual.syncAfterShock,
    therapyCable: context.therapyCable,
    padsOn: context.patient?.attachments.pads === true,
    impedanceOhm: context.padImpedanceOhm,
    aed: context.profile.aed,
    patient: context.patient,
  };
}

/**
 * The therapy facts the input pipeline and the soft-key source read.
 *
 * @param context - The context of the machine.
 * @returns The facts.
 */
export function therapyFactsOfContext(context: MachineContext): TherapyFacts {
  return therapyFactsOf(context.therapy, context.therapyCable, alarmResetOfferedIn(context));
}

/**
 * The selected energy (D3-MAN-059, D3-AED-061): the energy of Manual Defib mode, or in AED mode the
 * AED energy of the next shock.
 *
 * @param context - The context of the machine.
 * @returns The energy, or `undefined` outside Manual Defib and AED mode.
 */
export function selectedEnergyOf(
  context: Pick<MachineContext, "therapy" | "profile" | "traineeSettings">,
): ManualEnergyJ | undefined {
  const { therapy } = context;
  if (therapy.aed !== undefined) {
    return aedEnergyOf(context.profile.aed, context.traineeSettings.category, therapy.shocks);
  }
  return therapy.manual?.energyJ;
}

/**
 * The shock counter of the mission (D3-MAN-047, D3-MAN-059).
 *
 * @param context - The context of the machine.
 * @returns The counter.
 */
export function shockCountOf(context: Pick<MachineContext, "therapy">): number {
  return context.therapy.shocks;
}

/**
 * The sync state in Manual Defib mode.
 *
 * @param context - The context of the machine.
 * @returns The state, or `undefined` outside Manual Defib mode.
 */
export function syncOf(context: Pick<MachineContext, "therapy">): SyncState | undefined {
  return context.therapy.manual?.sync;
}

/**
 * Whether sync is on (D3-SYN-004, D3-SYN-019).
 *
 * @param context - The context of the machine.
 * @returns `true` while sync is on.
 */
export function syncOnOf(context: Pick<MachineContext, "therapy">): boolean {
  return syncOf(context)?.on === true;
}

/** The sync part of the status (D3-SYN-004); this device never sends a sync mode. */
export interface SyncStatusPart {
  readonly on: boolean;
}

/** The therapy fields of the status (D3-MAN-059, D3-MAN-047, D3-SYN-004). */
export interface TherapyStatusPart {
  readonly selectedEnergyJ?: ManualEnergyJ;
  readonly shockCount: number;
  readonly sync: SyncStatusPart;
}

/**
 * The therapy fields of the status while the device is powered: `selectedEnergyJ` in Manual Defib
 * and AED mode, `shockCount` and `sync` (D3-MAN-059, D3-AED-061).
 *
 * @param context - The context of the machine.
 * @returns The fields.
 */
export function therapyStatusPartOf(context: MachineContext): TherapyStatusPart {
  const energyJ = selectedEnergyOf(context);
  return {
    ...(energyJ === undefined ? {} : { selectedEnergyJ: energyJ }),
    shockCount: shockCountOf(context),
    sync: { on: syncOnOf(context) },
  };
}
