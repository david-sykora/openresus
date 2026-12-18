import type { MonitorC3Mode } from "@openresus/protocol";

import { leadIiValidOf } from "../pacer/pacer-view.js";
import { KEY_NAMES } from "./keys.js";

import type { PacerInput, PacerTimerName } from "../pacer/pacer-effects.js";
import type { PatientChange } from "../pacer/pacer-patient.js";
import type { PacerEvent } from "../pacer/pacer-step.js";
import type { MachineContext } from "./context.js";
import type { KeyName } from "./keys.js";
import type { MachineEvent } from "./machine-event.js";

/** The timers of the region `pacer` by the type of their event. */
const PACER_TIMER_EVENTS: ReadonlyMap<string, PacerTimerName> = new Map([
  ["timer.pacerPulse", "pacerPulse"],
  ["timer.pacerSelect", "pacerSelect"],
  ["timer.pacerPrompt", "pacerPrompt"],
  ["timer.fixPrompt", "fixPrompt"],
  ["timer.pacerNote", "pacerNote"],
]);

/** The keys by the type of their key-down event. */
const PRESS_KEYS: ReadonlyMap<string, KeyName> = new Map(
  KEY_NAMES.map((key): readonly [string, KeyName] => [`press.${key}`, key]),
);

/** The modes the region `mode` enters. */
const MODE_EVENTS: ReadonlyMap<string, MonitorC3Mode> = new Map<string, MonitorC3Mode>([
  ["mode.enterMonitoring", "monitoring"],
  ["mode.enterAed", "aed"],
  ["mode.enterManual", "manual"],
  ["mode.enterPacer", "pacer"],
]);

/** The changes of the pads, the cable and the ECG electrodes the pacer looks at. */
const PATIENT_EVENTS: ReadonlyMap<string, PatientChange> = new Map<string, PatientChange>([
  ["patient.padsOn", "padsOn"],
  ["patient.padsOff", "padsOff"],
  ["patient.cableOn", "cableOn"],
  ["patient.cableOff", "cableOff"],
  ["patient.leadOn", "leadOn"],
  ["patient.leadOff", "leadOff"],
  ["patient.ecgCableOn", "ecgCableOn"],
  ["patient.ecgCableOff", "ecgCableOff"],
]);

/** The events that stand for one event of the region whatever their data. */
const FIXED_EVENTS: ReadonlyMap<string, PacerEvent> = new Map<string, PacerEvent>([
  ["dial.press", { kind: "jogPress" }],
  ["release.home", { kind: "homeRelease" }],
  ["release.monitor", { kind: "monitorRelease" }],
  ["manual.entered", { kind: "manualEntered" }],
  ["mode.leftPacer", { kind: "modeLeft" }],
]);

/** The events of the region that are neither keys, timers, modes nor patient changes. */
function dataEventOf(event: MachineEvent): PacerEvent | undefined {
  if (event.type === "dial.rotate") {
    return { kind: "jogRotate", delta: event.delta };
  }
  return event.type === "patient.qrs" ? { kind: "qrs", atMs: event.at } : undefined;
}

/**
 * The event of the region `pacer` that a machine event stands for (13-statechart, region `pacer`):
 * the mode entries, the keys, the softkeys and the jog dial, a short press of Home, the pads, the
 * cable and the ECG electrodes, the QRS of the server rhythm and the timers.
 *
 * @param event - A machine event.
 * @returns The event of the region, or `undefined` for an event it does not take.
 */
export function pacerEventOf(event: MachineEvent): PacerEvent | undefined {
  const fixed = FIXED_EVENTS.get(event.type);
  if (fixed !== undefined) {
    return fixed;
  }
  const key = PRESS_KEYS.get(event.type);
  if (key !== undefined) {
    return { kind: "key", key };
  }
  const timer = PACER_TIMER_EVENTS.get(event.type);
  if (timer !== undefined) {
    return { kind: "timer", name: timer };
  }
  const mode = MODE_EVENTS.get(event.type);
  if (mode !== undefined) {
    return { kind: "mode", mode };
  }
  const change = PATIENT_EVENTS.get(event.type);
  return change === undefined ? dataEventOf(event) : { kind: "patient", change };
}

/**
 * What the steps of the region look at, read from the context. The cable events carry the new
 * state of the cable themselves, because the region `therapy`, which stores it, may act after
 * this region.
 *
 * @param context - The context of the machine.
 * @param event - The event that is handled.
 * @returns The input of a step.
 */
export function pacerInputOf(context: MachineContext, event: MachineEvent): PacerInput {
  const { patient } = context;
  const cable =
    event.type === "patient.cableOn" || event.type === "patient.cableOff"
      ? event.type === "patient.cableOn"
      : context.therapyCableConnected;
  return {
    nowMs: context.clock.now(),
    cableConnected: cable,
    padsOn: patient?.attachments.pads ?? false,
    leadIiValid: leadIiValidOf(patient),
    hr: context.monitoring.ecg.hr,
    captured: patient?.flags.pacingCaptured ?? false,
  };
}
