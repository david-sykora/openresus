import type { DeviceAction } from "@openresus/protocol";

import { ECG12_ANALYSIS_MS, ECG12_READY_MS } from "../ecg12/index.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { MANUAL_ENTRY_MS } from "../therapy/therapy-times.js";
import {
  click,
  dialPress,
  effectsOfType,
  powerOn,
  profileWith,
  rotate,
  send,
  sendPatient,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { applyMode } from "./metronome-rig.test-support.js";
import { labelsOf, textKeys } from "./pacer-rig.test-support.js";

import type { Ecg12Phase, Ecg12State } from "../ecg12/index.js";
import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

export {
  click,
  dialPress,
  effectsOfType,
  labelsOf,
  profileWith,
  rotate,
  send,
  snapshotOf,
  textKeys,
};

/** The start-up tone is played 1.4 s after the home screen is complete (SN07): the tests of the 12-lead ECG start after it. */
const STARTUP_TONE_SETTLED_MS = 2000;

/** The patient of the 12-lead ECG tests: the 6-pole cable on the patient, sinus rhythm. */
export const ECG12_PATIENT: PatientOverrides = {
  attachments: { ecgLeads: { set: "twelveLead", off: [] } },
};

/**
 * A device switched on in monitoring mode with the hooks of the device and a patient.
 *
 * @param patient - The patient given before the switch-on.
 * @param options - More options of the harness.
 * @returns The running machine.
 */
export function ecg12Rig(
  patient: PatientOverrides | null = ECG12_PATIENT,
  options: HarnessOptions = {},
): Harness {
  const harness = startMachine({ hooks: DEVICE_AREA_HOOKS, ...options });
  if (patient !== null) {
    sendPatient(harness, monitoredPatient(patient));
  }
  powerOn(harness);
  harness.clock.advanceBy(STARTUP_TONE_SETTLED_MS);
  return harness;
}

/** A device in monitoring mode whose CPR metronome runs on (started in manual mode with the menu, CP05, and kept by Monitor). */
export function ecg12RigWithMetronome(): Harness {
  const harness = ecg12Rig();
  click(harness, "manual");
  harness.clock.advanceBy(MANUAL_ENTRY_MS);
  applyMode(harness, "adult30to2");
  click(harness, "monitor");
  return harness;
}

/** The state of the region `ecg12`. */
export function ecg12Of(harness: Harness): Ecg12State {
  return snapshotOf(harness).context.ecg12;
}

/** The phase of the region `ecg12`. */
export function phaseOf(harness: Harness): Ecg12Phase {
  return ecg12Of(harness).phase;
}

/** The entries of an object without some keys. */
function without(source: object, keys: readonly string[]): Readonly<Record<string, unknown>> {
  return Object.fromEntries(Object.entries(source).filter(([key]) => !keys.includes(key)));
}

/**
 * Everything a key that has no effect must leave alone: the state value, the whole context but the
 * clock, the hooks and the random source, the number of effects and of log lines. Two equal
 * observations mean that no region acted (the cells "-" of the control matrix of 10).
 */
export interface Observation {
  readonly value: unknown;
  readonly context: unknown;
  readonly effects: number;
  readonly logs: number;
}

/**
 * Observes a running machine.
 *
 * @param harness - The running machine.
 * @returns The state value, the context and the counts of the effects and the log lines.
 */
export function observe(harness: Harness): Observation {
  const snapshot = snapshotOf(harness);
  return {
    value: snapshot.value,
    context: without(snapshot.context, ["clock", "hooks", "ecg12Ids"]),
    effects: harness.effects.length,
    logs: harness.logs.length,
  };
}

/** The keys of the active message-line items, newest last. */
export function lineKeysOf(harness: Harness): readonly string[] {
  return snapshotOf(harness).context.messages.line.map((item) => item.key);
}

/** Opens the preview with `D-ECG`. */
export function openPreview(harness: Harness): void {
  click(harness, "soft5");
}

/** Opens the preview and waits until it is ready. */
export function toReady(harness: Harness): void {
  openPreview(harness);
  harness.clock.advanceBy(ECG12_READY_MS);
}

/** Presses `Start` in the ready preview: the patient dialog opens. */
export function toDialog(harness: Harness): void {
  toReady(harness);
  click(harness, "soft6");
}

/** Presses `OK` in the dialog: the analysis runs. */
export function toAnalysing(harness: Harness): void {
  toDialog(harness);
  click(harness, "soft6");
}

/** Lets the analysis end: the measured state. */
export function toMeasured(harness: Harness): void {
  toAnalysing(harness);
  harness.clock.advanceBy(ECG12_ANALYSIS_MS);
}

/** Turns the dial into the editing of the highlighted row: press, then `detents` detents. */
export function editRow(harness: Harness, delta: 1 | -1 = 1, detents = 1): void {
  dialPress(harness);
  rotate(harness, delta, detents);
}

/** The device actions of one type that went to the server. */
export function actionsOfType(
  harness: Harness,
  type: DeviceAction["type"],
): readonly DeviceAction[] {
  return harness.actions.filter((action) => action.type === type);
}

/** One open state of the region `ecg12` and how to bring a fresh device into it. */
export interface OpenState {
  readonly name: string;
  readonly phase: Ecg12Phase;
  /** The state three seconds later (a held key): the analysis ends within them; the preview has 6 s to go. */
  readonly phaseAfterHold: Ecg12Phase;
  readonly make: () => Harness;
}

/** Every open state of the region (10 "States"), each reached the way a user reaches it. */
export const OPEN_STATES: readonly OpenState[] = [
  {
    name: "preview.filling",
    phase: "preview.filling",
    phaseAfterHold: "preview.filling",
    make: (): Harness => {
      const harness = ecg12Rig();
      openPreview(harness);
      harness.clock.advanceBy(4000);
      return harness;
    },
  },
  {
    name: "preview.ready",
    phase: "preview.ready",
    phaseAfterHold: "preview.ready",
    make: (): Harness => {
      const harness = ecg12Rig();
      toReady(harness);
      return harness;
    },
  },
  {
    name: "patientData.select",
    phase: "patientData.select",
    phaseAfterHold: "patientData.select",
    make: (): Harness => {
      const harness = ecg12Rig();
      toDialog(harness);
      return harness;
    },
  },
  {
    name: "patientData.edit",
    phase: "patientData.edit",
    phaseAfterHold: "patientData.edit",
    make: (): Harness => {
      const harness = ecg12Rig();
      toDialog(harness);
      editRow(harness, 1, 1);
      return harness;
    },
  },
  {
    name: "analysing",
    phase: "analysing",
    phaseAfterHold: "measured",
    make: (): Harness => {
      const harness = ecg12Rig();
      toAnalysing(harness);
      harness.clock.advanceBy(1000);
      return harness;
    },
  },
  {
    name: "measured",
    phase: "measured",
    phaseAfterHold: "measured",
    make: (): Harness => {
      const harness = ecg12Rig();
      toMeasured(harness);
      return harness;
    },
  },
];
