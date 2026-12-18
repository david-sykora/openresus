import type { MonitorC3Mode } from "@openresus/protocol";

import { enterAed, leaveAed } from "./aed-entry.js";
import { restartModeClock, stopModeClock } from "./clocks.js";
import { firstEnergyOf } from "./energy-list.js";
import { dischargeSilently } from "./manual-flow.js";
import { change, emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { ACTIVATED_TEXT, DEACTIVATED_TEXT } from "./therapy-log.js";
import { isChargeHeld } from "./therapy-model.js";
import { MANUAL_ENTRY_MS } from "./therapy-times.js";

import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/** The state of manual mode that a mode change or a switch-off leaves behind. */
const LEFT_MANUAL = {
  phase: undefined,
  charge: undefined,
  note: undefined,
  reminder: false,
  jogOnEnergy: false,
} as const;

/**
 * The Manual or Charge key, or the correct access code, selects manual mode (MA01, C3-MAN-001,
 * C3-MAN-004): the previous screen stays and the panel is drawn 1.5 s later.
 *
 * @param draft - The draft, outside manual mode.
 * @returns The draft in the entering state.
 */
function enterManual(draft: Draft): Draft {
  if (draft.state.phase !== undefined) {
    return draft;
  }
  return emit(
    change(draft, {
      phase: "entering",
      enteringFrom: draft.state.lastMode,
      lastMode: "manual",
    }),
    startTherapyTimer("manualEntry", MANUAL_ENTRY_MS),
  );
}

/**
 * The panel is drawn (MA05, C3-MAN-005, C3-MAN-061): the energy of the mission, the jog dial on
 * it, the reminder text if the setup asks for it, the mode clock from zero unless the device comes
 * directly from AED mode, the metronome autostart, `syncChanged` with the stored sync mode at the
 * first entry of the mission (SY17, C3-SYN-017) and the entry in the event log.
 *
 * @param draft - The draft, in the entering state.
 * @param input - What the step looks at.
 * @returns The draft in the idle state.
 */
export function finishEntry(draft: Draft, input: TherapyInput): Draft {
  if (draft.state.phase !== "entering") {
    return draft;
  }
  const { energyJ, enteringFrom } = draft.state;
  const sync: readonly TherapyEffect[] =
    energyJ === undefined ? [{ kind: "sync", mode: input.syncMode }] : [];
  const entered = emit(
    change(draft, {
      phase: "idle",
      // The AED panel stayed on the screen during the switch from AED mode (C3-MAN-004); now it goes.
      aed: undefined,
      energyJ: energyJ ?? firstEnergyOf(input.setup),
      jogOnEnergy: true,
      reminder: input.setup.defib.reminderAnalyse,
    }),
    { kind: "raise", event: "manual.entered" },
    ...sync,
    { kind: "log", text: ACTIVATED_TEXT },
  );
  return enteringFrom === "aed" ? entered : restartModeClock(entered);
}

/**
 * Manual mode is left for AED, monitoring or pacer mode (MA27 to MA29, C3-MAN-039, C3-MAN-052 to
 * C3-MAN-054): a charge goes without a message, the CPR timer keeps running, and the entry
 * `Defibrillator deactivated` follows when the panel had been drawn. Pacer mode switches the
 * metronome off (MA29, C3-MAN-053). A held charge ends the pause of the metronome: the silent
 * discharge stops the 10 s timer, so the metronome resumes now (C3-CPR-015, OQ-799).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @param mode - The mode that is entered.
 * @returns The draft outside manual mode.
 */
function leaveManual(draft: Draft, input: TherapyInput, mode: MonitorC3Mode): Draft {
  const { phase } = draft.state;
  if (phase === undefined) {
    return draft;
  }
  const discharged = dischargeSilently(draft, input);
  const effects: TherapyEffect[] = [stopTherapyTimer("manualEntry"), stopTherapyTimer("instrMsg")];
  if (phase !== "entering") {
    effects.push({ kind: "log", text: DEACTIVATED_TEXT });
    if (mode === "pacer") {
      effects.push({ kind: "raise", event: "metronome.stop" });
    } else if (isChargeHeld(phase)) {
      effects.push({ kind: "raise", event: "metronome.resume" });
    }
  }
  const stopped = emit(discharged, ...effects);
  return change(stopped, LEFT_MANUAL);
}

/**
 * A mode was entered (13-statechart, `mode.enter*`): manual mode starts its panel, AED mode starts
 * its states, the other modes end both. The mode clock restarts when AED mode is entered from
 * monitoring or pacer mode and stops in those modes, but keeps running across a direct switch
 * between AED and manual mode (CT05, CT06, C3-MAN-049, C3-AED-005).
 *
 * @param draft - The draft.
 * @param mode - The mode that was entered.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onModeEntered(draft: Draft, mode: MonitorC3Mode, input: TherapyInput): Draft {
  const { lastMode, modeEntered } = draft.state;
  if (mode === "manual") {
    return change(enterManual(leaveAed(draft, input, mode)), { modeEntered: true });
  }
  if (mode === "aed") {
    const left = change(leaveManual(draft, input, mode), { lastMode: mode, modeEntered: true });
    const kept = lastMode === "manual" || lastMode === "aed";
    // From monitoring mode the screen follows in stages; at the switch-on it is drawn at once (C3-AED-004).
    const staged = modeEntered && lastMode === "monitoring";
    return enterAed(kept ? left : restartModeClock(left), input, staged);
  }
  const left = change(leaveAed(leaveManual(draft, input, mode), input, mode), {
    lastMode: mode,
    modeEntered: true,
  });
  return stopModeClock(left);
}
