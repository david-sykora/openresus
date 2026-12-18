import type { MonitorC3Mode } from "@openresus/protocol";

import { dischargeAed, stopAnalysis } from "./aed-discharge.js";
import { changeAed } from "./aed-draft.js";
import { electrodesOk, energyUnlocked } from "./aed-electrodes.js";
import { freshAed, isAnalysisPhase, isChargePhase, pausesMetronome } from "./aed-model.js";
import { toConnect, toCpr, toReady } from "./aed-phases.js";
import { restartCpr } from "./clocks.js";
import { change, emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { AED_ACTIVATED_TEXT, DEACTIVATED_TEXT } from "./therapy-log.js";
import { AED_CURVES_MS, AED_PANEL_MS } from "./therapy-times.js";

import type { AedReveal } from "./aed-model.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/**
 * AED mode is entered (AE01 to AE03, C3-AED-001, C3-AED-009): the AED energy is the setup value at
 * the first entry of the mission and kept afterwards, the energy selection is active with unlocked
 * energy, and the first state follows the electrodes: `aed.pressAnalyse`, with Autostart
 * `aed.autoWarning`, or `aed.connect`. The metronome autostart (CP23) and the mode clock (CT05)
 * belong to their own regions and steps.
 *
 * @param draft - The draft, outside AED mode and with manual mode left.
 * @param input - What the step looks at.
 * @param staged - The device comes from monitoring mode: the screen follows in stages.
 * @returns The draft in the first state of AED mode.
 */
export function enterAed(draft: Draft, input: TherapyInput, staged: boolean): Draft {
  const energyJ = draft.state.aedEnergyJ ?? input.setup.defib.autoEnergyAedAdultJ;
  const fresh = freshAed("connect", energyUnlocked(input));
  const entered = emit(
    change(draft, {
      aed: staged ? { ...fresh, reveal: "previous" } : fresh,
      aedEnergyJ: energyJ,
    }),
    { kind: "log", text: AED_ACTIVATED_TEXT },
    ...(staged
      ? [startTherapyTimer("aedCurves", AED_CURVES_MS), startTherapyTimer("aedPanel", AED_PANEL_MS)]
      : []),
  );
  return electrodesOk(input) ? toReady(entered, input) : entered;
}

/**
 * The screen follows the entry from monitoring mode (C3-AED-004, OQ-674): the curve fields of AED
 * mode at 0.7 s, the panel at 1.8 s. The state is not touched.
 *
 * @param draft - The draft.
 * @param reveal - The stage that is reached.
 * @returns The draft; unchanged outside AED mode.
 */
export function revealAed(draft: Draft, reveal: AedReveal): Draft {
  return changeAed(draft, { reveal });
}

/** What leaving AED mode does to the metronome: pacer mode stops it, an analysis or a charge ends its pause (C3-AED-063, C3-AED-061, OQ-675). */
function metronomeEffectOf(paused: boolean, mode: MonitorC3Mode): readonly TherapyEffect[] {
  if (mode === "pacer") {
    return [{ kind: "raise", event: "metronome.stop" }];
  }
  return paused ? [{ kind: "raise", event: "metronome.resume" }] : [];
}

/**
 * AED mode is left for manual, monitoring or pacer mode (AE42, AE46, AE47, C3-AED-073,
 * C3-AED-074): the analysis stops without a decision, the energy is discharged without a message,
 * the tones stop; the CPR timer, the mode clock and the shock counter stay. The state itself goes
 * with the mode, except for manual mode, whose panel needs 1.5 s: the state stays and the stage
 * timers of the AED screen stop, so the screen that is drawn (the monitoring screen, the curve
 * fields without a panel, or the AED panel) stays until `finishEntry` removes the state. Leaving for
 * monitoring or pacer mode writes `Defibrillator deactivated`; the switch to manual mode writes
 * only the activation of manual mode (OQ-672).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @param mode - The mode that is entered.
 * @returns The draft outside AED mode.
 */
export function leaveAed(draft: Draft, input: TherapyInput, mode: MonitorC3Mode): Draft {
  const { aed } = draft.state;
  if (aed === undefined) {
    return draft;
  }
  const stopped = emit(
    stopAnalysis(dischargeAed(draft, input)),
    stopTherapyTimer("aedCurves"),
    stopTherapyTimer("aedPanel"),
  );
  const log: readonly TherapyEffect[] =
    mode === "manual" ? [] : [{ kind: "log", text: DEACTIVATED_TEXT }];
  const left = emit(
    stopped,
    stopTherapyTimer("note"),
    ...metronomeEffectOf(pausesMetronome(aed.phase), mode),
    ...log,
  );
  // The screen that is drawn stays while the manual panel switches in, whatever stage of the AED
  // screen that is: the stage timers are stopped, `reveal` is kept (C3-MAN-004, OQ-805).
  return mode === "manual" ? left : change(left, { aed: undefined });
}

/** The electrodes are lost during the warning or the analysis (AE09, C3-AED-029). */
function loseDuringAnalysis(draft: Draft, input: TherapyInput): Draft {
  const stopped = dischargeAed(stopAnalysis(draft), input);
  return toConnect(emit(stopped, { kind: "raise", event: "metronome.resume" }));
}

/** The electrodes are lost with a charge held: if readiness had been reached this is an aborted shock (AE10, C3-AED-029, C3-AED-054). */
function loseDuringCharge(draft: Draft, input: TherapyInput): Draft {
  const ready = draft.state.aed?.ready === true;
  const discharged = dischargeAed(draft, input);
  return toConnect(
    emit(ready ? restartCpr(discharged) : discharged, { kind: "raise", event: "metronome.resume" }),
  );
}

/**
 * The pads or the cable changed (AE05 to AE10): in `aed.connect` usable electrodes lead to `Press
 * Analyse` or the warning; lost electrodes lead to `aed.connect` from every other state, with the
 * analysis stopped and a charge discharged.
 *
 * @param draft - The draft, in AED mode.
 * @param input - What the step looks at, after the change.
 * @returns The draft.
 */
export function onAedElectrodes(draft: Draft, input: TherapyInput): Draft {
  const { aed } = draft.state;
  if (aed === undefined) {
    return draft;
  }
  const usable = electrodesOk(input);
  if (aed.phase === "connect") {
    return usable ? toReady(draft, input) : draft;
  }
  if (usable) {
    return draft;
  }
  if (isAnalysisPhase(aed.phase)) {
    return loseDuringAnalysis(draft, input);
  }
  return isChargePhase(aed.phase) ? loseDuringCharge(draft, input) : toConnect(draft);
}

/**
 * The CPR timer reaches the interval (AE31, AE32, C3-AED-056, OQ-657): `Perform CPR` gives way to
 * `Press Analyse`, or with Autostart to the warning.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft; unchanged outside `aed.cpr`.
 */
export function onAedInterval(draft: Draft, input: TherapyInput): Draft {
  return draft.state.aed?.phase === "cpr" ? toReady(draft, input) : draft;
}

/**
 * `Perform CPR` follows the note after 4.6 s (AE26, C3-AED-050, C3-AED-052, C3-AED-055).
 *
 * @param draft - The draft.
 * @returns The draft; unchanged outside the notes.
 */
export function finishNote(draft: Draft): Draft {
  const phase = draft.state.aed?.phase;
  const isNote = phase === "shockPerformed" || phase === "noShock" || phase === "shockAborted";
  return isNote ? toCpr(draft, true) : draft;
}
