import type { DeviceAction } from "@openresus/protocol";

import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { stimOf } from "../pacer/pacer-markers.js";
import {
  click,
  effectsOfType,
  powerOn,
  profileWith,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { menuViewOf } from "./menu-view.js";
import { softkeyLineOf } from "./selectors/softkeys.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { PacerState } from "../pacer/pacer-model.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

export { profileWith };

/** The patient of the pacer tests: the 4-pole cable (lead II valid) and the pads on the patient. */
export const PACER_PATIENT: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "limb5", off: [] } },
};

/** The patient with the pads on the patient and no ECG cable: lead II is not valid. */
export const NO_ECG_CABLE: PatientOverrides = {
  attachments: { pads: true, ecgLeads: { set: "none", off: [] } },
};

/** The patient with the 4-pole cable and the pads off the patient. */
export const PADS_OFF: PatientOverrides = {
  attachments: { pads: false, ecgLeads: { set: "limb5", off: [] } },
};

/**
 * A device with the hooks of the device, switched on in monitoring mode with a patient.
 *
 * @param patient - The patient given before the switch-on.
 * @param options - More options of the harness.
 * @returns The running machine.
 */
export function pacerRig(
  patient: PatientOverrides | null = PACER_PATIENT,
  options: HarnessOptions = {},
): Harness {
  const harness = startMachine({ hooks: DEVICE_AREA_HOOKS, ...options });
  if (patient !== null) {
    sendPatient(harness, monitoredPatient(patient));
  }
  powerOn(harness);
  return harness;
}

/** A device in pacer mode with the placement picture closed: the basic panel, the pacer inactive. */
export function pacerModeRig(
  patient: PatientOverrides | null = PACER_PATIENT,
  options: HarnessOptions = {},
): Harness {
  const harness = pacerRig(patient, options);
  click(harness, "pacer");
  click(harness, "soft4");
  return harness;
}

/** The pacer state in the context. */
export function pacerOf(harness: Harness): PacerState {
  return snapshotOf(harness).context.pacer;
}

/** Gives the machine a new patient, as a change of the attachments does. */
export function changePatient(harness: Harness, patient: PatientOverrides): void {
  sendPatient(harness, monitoredPatient(patient));
}

/** A QRS of the server rhythm at the time now. */
export function qrsNow(harness: Harness): void {
  send(harness, { type: "patient.qrs", at: harness.clock.now() });
}

/**
 * The patient's own rhythm at a rate: a QRS every 60 / rate s until the HR field shows a number
 * (the first value comes 5 s after the first QRS, C3-ECG-018). The rate must give whole
 * milliseconds.
 */
export function giveHr(harness: Harness, bpm: number): void {
  const intervalMs = 60_000 / bpm;
  const beats = Math.ceil(6000 / intervalMs) + 2;
  for (let beat = 0; beat < beats; beat += 1) {
    harness.clock.advanceBy(intervalMs);
    qrsNow(harness);
  }
}

/** One detent of the jog dial, `count` times. */
export function detents(harness: Harness, delta: 1 | -1, count = 1): void {
  for (let detent = 0; detent < count; detent += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
}

/**
 * Selects the intensity field and turns the jog dial up to a value, then ends the selection with
 * `OK`. From 0 mA the first detent gives 10 mA, then 5 mA steps.
 */
export function setIntensity(harness: Harness, targetMa: number): void {
  click(harness, "soft3");
  detents(harness, 1, targetMa <= 10 ? 1 : 1 + (targetMa - 10) / 5);
  click(harness, "soft7");
}

/** Selects the frequency field, turns the jog dial `steps` detents and ends the selection with `OK`. */
export function stepFrequency(harness: Harness, delta: 1 | -1, steps: number): void {
  click(harness, "soft5");
  detents(harness, delta, steps);
  click(harness, "soft7");
}

/** A running pacer in pacer mode at 10 mA, 70 /min, DEMAND, started at the clock time now. */
export function runningRig(
  patient: PatientOverrides | null = PACER_PATIENT,
  options: HarnessOptions = {},
): Harness {
  const harness = pacerModeRig(patient, options);
  setIntensity(harness, 10);
  return harness;
}

/** The `pacingChanged` actions the device sent, in order. */
export function pacingActions(harness: Harness): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === "pacingChanged");
}

/** What a `pacingChanged` action reports, without the time. */
export interface PacingPayload {
  readonly on: boolean;
  readonly rateBpm: number;
  readonly currentMa: number;
  readonly mode: "demand" | "nonDemand";
  readonly paused: boolean;
  readonly overdrive?: boolean;
  readonly pauseKind?: "stopped" | "quarterRate";
}

/** The payloads of the `pacingChanged` actions without the time, in order. */
export function pacingPayloads(harness: Harness): readonly PacingPayload[] {
  return harness.actions.flatMap((action): readonly PacingPayload[] =>
    action.type === "pacingChanged"
      ? [
          {
            on: action.on,
            rateBpm: action.rateBpm,
            currentMa: action.currentMa,
            mode: action.mode,
            paused: action.paused,
            ...(action.overdrive === undefined ? {} : { overdrive: action.overdrive }),
            ...(action.pauseKind === undefined ? {} : { pauseKind: action.pauseKind }),
          },
        ]
      : [],
  );
}

/** The key of the instruction line the hooks give now, without its prefix. */
export function instructionOf(harness: Harness): string | undefined {
  const { context } = snapshotOf(harness);
  return context.hooks
    .instructionText(menuViewOf(context))
    ?.textKey.replace("device.monitorC3.msg.", "");
}

/** Whether the jog symbol stands before the instruction. */
export function jogSymbolOf(harness: Harness): boolean {
  const { context } = snapshotOf(harness);
  return context.hooks.instructionText(menuViewOf(context))?.jogSymbol ?? false;
}

/** The labels of the softkey line as short strings: the key without its prefix, `-` for an empty slot, `*` after a greyed label. */
export function labelsOf(harness: Harness): readonly string[] {
  return softkeyLineOf(snapshotOf(harness)).labels.map((label) => {
    switch (label.kind) {
      case "blank":
        return "-";
      case "symbol":
        return label.symbol;
      case "text":
        return (
          label.textKey.replace("device.monitorC3.softkey.", "") +
          (label.greyed === true ? "*" : "")
        );
    }
  });
}

/** The keys of the active message-line items and technical texts, newest last. */
export function textKeys(harness: Harness): readonly string[] {
  const { messages } = snapshotOf(harness).context;
  return [
    ...messages.technical.map((entry) => entry.key),
    ...messages.line.map((item) => item.key),
  ];
}

/** The text of the lines the machine wrote into the event log, in order. */
export function logLines(harness: Harness): readonly string[] {
  return harness.logs.map((entry) => entry.text);
}

/** The state of `STIM` now. */
export function stimNow(harness: Harness): string {
  return stimOf(pacerOf(harness), harness.clock.now());
}

/** The number of pulses delivered so far. */
export function pulseTimes(harness: Harness): readonly number[] {
  return pacerOf(harness).pulses.map((pulse) => pulse.atMs);
}

export { click, effectsOfType, send, snapshotOf };
