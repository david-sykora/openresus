import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient, patientWith } from "../monitoring/fixtures.test-support.js";
import { SYNC_MODES } from "../sync/sync-model.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  click,
  dialPress,
  effectsOfType,
  enterManual,
  powerOn,
  rotate,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { menuViewOf } from "./menu-view.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { SyncMode } from "../sync/sync-model.js";
import type { TherapyState } from "../therapy/therapy-model.js";
import type { PlayToneEffect } from "./effects.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

export { monitoredPatient, patientWith };

/** The patient of the manual tests: the pads on the patient. */
export const PADS_ON: PatientOverrides = { attachments: { pads: true } };

/** The patient with the pads plugged in but off the patient. */
export const PADS_OFF: PatientOverrides = { attachments: { pads: false } };

/**
 * A device with the hooks of the device, switched on in monitoring mode with a patient who has the
 * pads on, or none.
 *
 * @param patient - The patient snapshot given before the switch-on, or none.
 * @param options - More options of the harness.
 * @returns The running machine.
 */
export function manualRig(
  patient: PatientOverrides | null = PADS_ON,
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
 * A device in manual mode with its panel drawn: switched on with On/Off, then the Manual key and
 * the 1.5 s of the switch.
 *
 * @param patient - The patient snapshot given before the switch-on, or none.
 * @param options - More options of the harness.
 * @returns The running machine in the idle state with the jog dial on the energy.
 */
export function idleRig(
  patient: PatientOverrides | null = PADS_ON,
  options: HarnessOptions = {},
): Harness {
  const harness = manualRig(patient, options);
  enterManual(harness);
  return harness;
}

/**
 * Chooses a sync mode in the sync menu: `Sync` opens it on the stored mode, the jog dial moves to
 * the row of the wanted mode and a jog press applies it (SY01, SY04, SY05).
 *
 * @param harness - The running machine in manual mode.
 * @param mode - The mode to apply.
 */
export function selectSync(harness: Harness, mode: SyncMode): void {
  click(harness, "soft2");
  const stored = snapshotOf(harness).context.sync.mode;
  const detents = SYNC_MODES.indexOf(mode) - SYNC_MODES.indexOf(stored);
  rotate(harness, detents < 0 ? -1 : 1, Math.abs(detents));
  dialPress(harness);
}

/** The event log of a device from {@link asyncRig}: the entry of the manual panel and the change to Async (SY20). */
export const ASYNC_RIG_LOG: readonly string[] = [
  "Defibrillator activated (Man.)",
  "Sync setting: Async",
];

/**
 * A device in manual mode with its panel drawn and the sync mode `Async`: the Shock key held 0.2 s
 * delivers, as in the tests of the Async shock (the mission starts with Auto Sync, SY21).
 *
 * @param patient - The patient snapshot given before the switch-on, or none.
 * @param options - More options of the harness.
 * @returns The running machine in the idle state with the jog dial on the energy.
 */
export function asyncRig(
  patient: PatientOverrides | null = PADS_ON,
  options: HarnessOptions = {},
): Harness {
  const harness = idleRig(patient, options);
  selectSync(harness, "async");
  return harness;
}

/** The therapy part of the context. */
export function therapyOf(harness: Harness): TherapyState {
  return snapshotOf(harness).context.therapy;
}

/** The instruction line as a test reads it: the key of the text without its prefix and the jog symbol. */
export interface InstructionReading {
  readonly text: string;
  readonly jog: boolean;
}

/** The text key of the instruction line the hooks give now, and whether the jog symbol stands before it. */
export function instructionOf(harness: Harness): InstructionReading | undefined {
  const { context } = snapshotOf(harness);
  const text = context.hooks.instructionText(menuViewOf(context));
  return text === undefined
    ? undefined
    : { text: text.textKey.replace("device.monitorC3.msg.", ""), jog: text.jogSymbol };
}

/** The labels of the softkey line as short strings: the key without its prefix, or the symbol, or `-`. */
export function labelsOf(harness: Harness): readonly string[] {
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

/** Presses Charge and lets the charge run to the end: `Ready for shock`. */
export function chargeToReady(harness: Harness): void {
  click(harness, "charge");
  const { energyJ } = therapyOf(harness);
  harness.clock.advanceBy(chargeTimeMs(energyJ ?? 0, false));
}

/** The tones of the therapy the machine started so far, in order (the start-up tone is none). */
export function startedTones(harness: Harness): readonly string[] {
  return effectsOfType(harness, "playTone")
    .map((effect) => effect.id)
    .filter((id) => id !== "tone-startup");
}

/** The `playTone` effects of the therapy so far, in order. */
export function therapyTones(harness: Harness): readonly PlayToneEffect[] {
  return effectsOfType(harness, "playTone").filter((effect) => effect.id !== "tone-startup");
}

/** The tones the machine stopped so far, in order. */
export function stoppedTones(harness: Harness): readonly string[] {
  return effectsOfType(harness, "stopTone").map((effect) => effect.id);
}

/** The text of the event log, in order. */
export function logTexts(harness: Harness): readonly string[] {
  return harness.logs.map((entry) => entry.text);
}
