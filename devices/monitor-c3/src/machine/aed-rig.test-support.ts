import type { DeviceAction, MonitorC3SetupProfile } from "@openresus/protocol";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import {
  ASYSTOLE,
  FINE_FIBRILLATION,
  VENTRICULAR_FIBRILLATION,
  monitoredPatient,
} from "../monitoring/fixtures.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  click,
  effectsOfType,
  powerOn,
  profileWith,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { PADS_ON } from "./manual-rig.test-support.js";
import { menuViewOf } from "./menu-view.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { AedState } from "../therapy/aed-model.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

export { PADS_ON };

/** The patient of the shockable tests: the pads on a patient in coarse ventricular fibrillation with no pulse. */
export const SHOCKABLE: PatientOverrides = {
  attachments: { pads: true },
  rhythm: VENTRICULAR_FIBRILLATION,
  flags: { pulsePresent: false },
};

/** The patient of the non-shockable tests: the pads on a patient in sinus rhythm. */
export const NON_SHOCKABLE: PatientOverrides = PADS_ON;

/** The patient in asystole with the pads on: not shockable. */
export const ASYSTOLE_PATIENT: PatientOverrides = {
  attachments: { pads: true },
  rhythm: ASYSTOLE,
  flags: { pulsePresent: false },
};

/** The patient in fine ventricular fibrillation with the pads on: an intermediate rhythm, not shockable by default. */
export const FINE_VF_PATIENT: PatientOverrides = {
  attachments: { pads: true },
  rhythm: FINE_FIBRILLATION,
  flags: { pulsePresent: false },
};

/** The patient with the pads plugged in but off the patient (C3-AED-028). */
export const PADS_OFF_PATIENT: PatientOverrides = { attachments: { pads: false } };

/**
 * A device with the hooks of the device, switched on in monitoring mode with a patient, or none.
 *
 * @param patient - The patient snapshot given before the switch-on, or none.
 * @param options - More options of the harness.
 * @returns The running machine.
 */
export function monitoringRig(
  patient: PatientOverrides | null = SHOCKABLE,
  options: HarnessOptions = {},
): Harness {
  const harness = startMachine({ hooks: DEVICE_AREA_HOOKS, ...options });
  if (patient !== null) {
    sendPatient(harness, monitoredPatient(patient));
  }
  powerOn(harness);
  return harness;
}

/**
 * A device in AED mode: switched on with the AED key, so that the whole AED screen is drawn at once
 * (C3-AED-004; from monitoring mode it follows in stages, see {@link monitoringRig}).
 *
 * @param patient - The patient snapshot given before the switch-on, or none.
 * @param options - More options of the harness.
 * @returns The running machine in `aed.pressAnalyse` (or `aed.connect` without usable pads).
 */
export function aedRig(
  patient: PatientOverrides | null = SHOCKABLE,
  options: HarnessOptions = {},
): Harness {
  const harness = startMachine({ hooks: DEVICE_AREA_HOOKS, ...options });
  if (patient !== null) {
    sendPatient(harness, monitoredPatient(patient));
  }
  powerOn(harness, "aed");
  return harness;
}

/**
 * A device whose analysis started with the Analyse key (t0 is the press).
 *
 * @param patient - The patient snapshot given before the switch-on.
 * @param options - More options of the harness.
 * @returns The running machine in `aed.analysing`.
 */
export function analysisRig(
  patient: PatientOverrides | null = SHOCKABLE,
  options: HarnessOptions = {},
): Harness {
  const harness = aedRig(patient, options);
  click(harness, "analyse");
  return harness;
}

/**
 * A device with a shockable result and the charge complete: `Deliver shock` shows (preShock CPR
 * `none`, 200 J: readiness at t0 + 10.5 s).
 *
 * @param patient - The patient snapshot given before the switch-on.
 * @param options - More options of the harness.
 * @returns The running machine in `aed.deliverShock`.
 */
export function readyRig(
  patient: PatientOverrides | null = SHOCKABLE,
  options: HarnessOptions = {},
): Harness {
  const harness = analysisRig(patient, options);
  harness.clock.advanceBy(READY_AFTER_ANALYSE_MS);
  return harness;
}

/** From the Analyse press to readiness at 200 J: charging starts at 5.2 s and takes 5.3 s (C3-AED-036). */
export const READY_AFTER_ANALYSE_MS = 5200 + chargeTimeMs(200, false);

/** The state of AED mode in the context. */
export function aedOf(harness: Harness): AedState {
  const { aed } = snapshotOf(harness).context.therapy;
  if (aed === undefined) {
    throw new Error("The device is not in AED mode.");
  }
  return aed;
}

/** The text key of the instruction line the hooks give now, without its prefix. */
export function aedInstructionOf(harness: Harness): string | undefined {
  const { context } = snapshotOf(harness);
  return context.hooks
    .instructionText(menuViewOf(context))
    ?.textKey.replace("device.monitorC3.msg.", "");
}

/** The labels of the softkey line as short strings: the key without its prefix, or the symbol, or `-`. */
export function aedLabelsOf(harness: Harness): readonly string[] {
  return softkeyLineOf(snapshotOf(harness)).labels.map((label) => {
    switch (label.kind) {
      case "blank":
        return "-";
      case "symbol":
        return label.symbol;
      case "text":
        return label.textKey.replace("device.monitorC3.softkey.", "");
    }
  });
}

/** The setup with `Auto energy AED` ► `Locked` off: the energy softkeys stand and the energy can be selected (C3-SET-085). */
export const UNLOCKED_SETUP: MonitorC3SetupProfile = profileWith({
  defib: { aedEnergyLocked: false },
});

/** The setup with `Analyse AED` ► `Autostart` on (C3-SET-088). */
export const AUTOSTART_SETUP: MonitorC3SetupProfile = profileWith({
  defib: { aedAnalysisAutostart: true },
});

/**
 * The setup with preShock CPR of some compressions (C3-SET-086).
 *
 * @param compressions - The number of compressions N.
 * @param metronome - preShock `Metronome` is on (C3-SET-087).
 * @returns The profile.
 */
export function preShockSetup(
  compressions: 8 | 10 | 15 | 20,
  metronome = false,
): MonitorC3SetupProfile {
  return profileWith({
    defib: { preShockCprCompressions: compressions, preShockCprMetronome: metronome },
  });
}

/** The actions of one type that the device sent so far, in order. */
export function actionsOfType<TType extends DeviceAction["type"]>(
  harness: Harness,
  type: TType,
): readonly Extract<DeviceAction, Readonly<Record<"type", TType>>>[] {
  return harness.actions.filter(
    (action): action is Extract<DeviceAction, Readonly<Record<"type", TType>>> =>
      action.type === type,
  );
}

/** The voice prompts the machine started so far, in order. */
export function startedVoices(harness: Harness): readonly string[] {
  return effectsOfType(harness, "playVoice").map((effect) => effect.id);
}

/**
 * The server gives the device a new patient, as a change of the rhythm does.
 *
 * @param harness - The running machine.
 * @param patient - What the patient is now.
 */
export function changePatient(harness: Harness, patient: PatientOverrides): void {
  sendPatient(harness, monitoredPatient(patient));
}
