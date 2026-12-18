import type { PatientSnapshot } from "@openresus/protocol";

import { isMetronomeRunning } from "../../metronome/metronome-model.js";
import { isPacerActive } from "../../pacer/pacer-model.js";

import type { Co2Input } from "../../monitoring/co2-channel.js";
import type { QrsInput } from "../../monitoring/ecg-beats.js";
import type { EcgInput } from "../../monitoring/ecg-channel.js";
import type { SourceEvent } from "../../monitoring/ecg-source.js";
import type { PulseInput, Spo2Input } from "../../monitoring/spo2-channel.js";
import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../machine-event.js";

/**
 * The CPR metronome runs (C3-ECG-034): the QRS/pulse tone is silent while compression or
 * ventilation tones sound, and sounds again when the metronome stops (C3-CPR-013).
 */
export function metronomeRunning(context: MachineContext): boolean {
  return isMetronomeRunning(context.metronome);
}

/**
 * The patient an event is about: the snapshot of `patient.updated`, else the latest snapshot of the
 * context (the machine stores it with `patient.updated`, before the events that follow it).
 *
 * @param context - The context.
 * @param event - The event.
 * @returns The snapshot, or `undefined` before the first one.
 */
export function patientOf(
  context: MachineContext,
  event: MachineEvent,
): PatientSnapshot | undefined {
  return event.type === "patient.updated" ? event.snapshot : context.patient;
}

/**
 * The sync mode of manual mode shows the QRS markers whatever `ecg.qrsMarker` says (C3-ECG-008,
 * C3-SYN-007, OQ-709): in manual mode with the stored mode `Sync` or `Auto Sync`. In AED, pacer and
 * monitoring mode the stored mode does not apply (SY22).
 *
 * @param context - The context.
 * @returns `true` when the markers are shown whatever the setup says.
 */
export function syncMarkersShown(context: MachineContext): boolean {
  return context.mode === "manual" && context.sync.mode !== "async";
}

/** What the ECG channel looks at. */
export function ecgInputOf(context: MachineContext, event: MachineEvent): EcgInput {
  return {
    patient: patientOf(context, event),
    mode: context.mode,
    setup: context.setup,
    nowMs: context.clock.now(),
    pacerActive: isPacerActive(context.pacer),
  };
}

/** What a QRS needs besides the ECG input (C3-ECG-007, C3-ECG-008, C3-ECG-022, C3-ECG-034). */
export function qrsInputOf(context: MachineContext, event: MachineEvent): QrsInput {
  return {
    ...ecgInputOf(context, event),
    qrsVolume: context.sound.volumes.qrs,
    toneAllowed: !metronomeRunning(context),
    markersOn: context.setup.ecg.qrsMarker || syncMarkersShown(context),
    spo2: context.monitoring.spo2.values.spo2,
  };
}

/** What the SpO2 channel looks at. */
export function spo2InputOf(context: MachineContext, event: MachineEvent): Spo2Input {
  return { patient: patientOf(context, event), setup: context.setup };
}

/** What a pleth pulse needs besides the SpO2 input (SP11). */
export function pulseInputOf(context: MachineContext, event: MachineEvent): PulseInput {
  return {
    ...spo2InputOf(context, event),
    ecgDrivesHr: context.monitoring.ecg.upperValid,
    qrsVolume: context.sound.volumes.qrs,
    toneAllowed: !metronomeRunning(context),
  };
}

/** What the CO2 channel looks at. */
export function co2InputOf(context: MachineContext, event: MachineEvent): Co2Input {
  return { patient: patientOf(context, event) };
}

const SOURCE_EVENTS: ReadonlyMap<string, SourceEvent> = new Map<string, SourceEvent>([
  ["patient.padsOn", "padsOn"],
  ["patient.padsOff", "padsOff"],
  ["patient.leadOn", "leadOn"],
  ["patient.leadOff", "leadOff"],
  ["patient.ecgCableOn", "ecgCableOn"],
  ["patient.ecgCableOff", "ecgCableOff"],
  ["mode.enterPacer", "enterPacer"],
  ["pacer.start", "pacerStart"],
  ["pacer.stop", "pacerStop"],
]);

/**
 * What an event changed for the auto lead.
 *
 * @param type - The type of the event.
 * @returns The change; `updated` for a new snapshot and for the events that change no source.
 */
export function sourceEventOf(type: string): SourceEvent {
  return SOURCE_EVENTS.get(type) ?? "updated";
}
