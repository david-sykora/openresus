import { chargeTimeMs } from "./charge-time.js";
import { restartCpr, startCprIfStopped } from "./clocks.js";
import { stepEnergy } from "./energy-list.js";
import { withShockTime } from "./shock-times.js";
import { change, emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import { energySelectionText, noShockText, shockText } from "./therapy-log.js";
import { isChargeHeld, isReadyPhase } from "./therapy-model.js";
import {
  ABORT_NOTE_MS,
  METRONOME_RESUME_MS,
  READY_TIMEOUT_MS,
  SHOCK_ABORT_MS,
  SHOCK_HOLD_MS,
  SHOCK_NOTE_MS,
} from "./therapy-times.js";

import type { ManualEnergyJ } from "./energy-list.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/** The timers a charge, its ready stage and a shock attempt run. */
const CHARGE_TIMERS = [
  stopTherapyTimer("charge"),
  stopTherapyTimer("readyTimeout"),
  stopTherapyTimer("metResume"),
  stopTherapyTimer("shockHold"),
  stopTherapyTimer("syncWindow"),
  stopTherapyTimer("syncDelay"),
  stopTherapyTimer("shockAbort"),
] as const;

/**
 * The pads are plugged in and on the patient: the impedance class is `OK` (C3-MAN-010, `impedanceOk`).
 *
 * @param input - What the step looks at.
 * @returns `true` when a shock can be released.
 */
export function isImpedanceOk(input: TherapyInput): boolean {
  return input.cableConnected && input.padsOn;
}

/** The tones a discharge ends: the charging tone while charging, the ready tone from ready on (C3-MAN-037). */
function tonesEndedBy(draft: Draft, input: TherapyInput): readonly TherapyEffect[] {
  const { phase } = draft.state;
  const ended: TherapyEffect[] = [];
  if (phase === "charging" && input.setup.defib.chargingToneManual) {
    ended.push({ kind: "tone", id: "tone-charging", on: false });
  }
  if (isReadyPhase(phase)) {
    ended.push({ kind: "tone", id: "tone-ready", on: false });
  }
  return ended;
}

/**
 * The charge goes without a trace: the tones stop, the timers stop, the bar empties and manual mode
 * is idle again (C3-MAN-037, C3-MAN-039).
 *
 * @param draft - The draft, with a charge in any stage.
 * @param input - What the step looks at.
 * @returns The draft in the idle state.
 */
export function dischargeSilently(draft: Draft, input: TherapyInput): Draft {
  if (!isChargeHeld(draft.state.phase)) {
    return draft;
  }
  const ended = tonesEndedBy(draft, input);
  return change(emit(draft, ...ended, ...CHARGE_TIMERS), {
    phase: "idle",
    charge: undefined,
    syncReleasing: false,
  });
}

/**
 * `Cancel` and the other discharges of the user or of a technical abort (MA14): the charge goes,
 * the CPR timer restarts and a paused metronome resumes (C3-MAN-037, C3-MAN-039).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft; unchanged when nothing is charged.
 */
export function cancelCharge(draft: Draft, input: TherapyInput): Draft {
  if (!isChargeHeld(draft.state.phase)) {
    return draft;
  }
  return emit(restartCpr(dischargeSilently(draft, input)), {
    kind: "raise",
    event: "metronome.resume",
  });
}

/**
 * Charge in the idle state with the pads plugged in (MA11, C3-MAN-028): the bar fills over t(E),
 * the CPR timer starts if it is stopped, and a reminder or a temporary text goes.
 *
 * @param draft - The draft, in the idle state.
 * @param input - What the step looks at.
 * @returns The draft in the charging state.
 */
export function startCharge(draft: Draft, input: TherapyInput): Draft {
  const { energyJ } = draft.state;
  if (energyJ === undefined) {
    return draft;
  }
  const durationMs = chargeTimeMs(energyJ, input.batteryLow);
  const tone: readonly TherapyEffect[] = input.setup.defib.chargingToneManual
    ? [{ kind: "tone", id: "tone-charging", on: true }]
    : [];
  return startCprIfStopped(
    emit(
      change(draft, {
        phase: "charging",
        charge: { startedAtMs: input.nowMs, durationMs },
        note: undefined,
        reminder: false,
      }),
      stopTherapyTimer("instrMsg"),
      startTherapyTimer("charge", durationMs),
      ...tone,
    ),
  );
}

/**
 * The charge is complete (MA13, C3-MAN-031): `Ready for shock`, the ready tone, the paused
 * metronome and the two timers of the ready stage.
 *
 * @param draft - The draft, in the charging state.
 * @param input - What the step looks at.
 * @returns The draft in the ready state.
 */
export function finishCharge(draft: Draft, input: TherapyInput): Draft {
  if (draft.state.phase !== "charging") {
    return draft;
  }
  const chargingToneEnds: readonly TherapyEffect[] = input.setup.defib.chargingToneManual
    ? [{ kind: "tone", id: "tone-charging", on: false }]
    : [];
  return emit(
    change(draft, { phase: "ready" }),
    ...chargingToneEnds,
    { kind: "tone", id: "tone-ready", on: true },
    { kind: "raise", event: "metronome.pause" },
    startTherapyTimer("readyTimeout", READY_TIMEOUT_MS),
    startTherapyTimer("metResume", METRONOME_RESUME_MS),
  );
}

/**
 * Selects an energy: the box shows it at once, the jog dial is assigned to it again and the
 * change is logged, also when a softkey sets the energy that is selected already (MA06, MA10,
 * MA16, C3-MAN-024, C3-MAN-025, OQ-786).
 *
 * @param draft - The draft.
 * @param energyJ - The new energy.
 * @returns The draft.
 */
export function selectEnergy(draft: Draft, energyJ: ManualEnergyJ): Draft {
  return emit(change(draft, { energyJ, jogOnEnergy: true }), {
    kind: "log",
    text: energySelectionText(energyJ),
  });
}

/**
 * One detent of the jog dial on the energy (MA06, MA07, MA16): one level, no wrap. While charging a
 * step discharges as `Cancel` first (OQ-686); at the end of the list nothing happens.
 *
 * @param draft - The draft, with the jog dial assigned to the energy.
 * @param input - What the step looks at.
 * @param delta - One detent, `1` clockwise.
 * @returns The draft.
 */
export function stepEnergyByJog(draft: Draft, input: TherapyInput, delta: 1 | -1): Draft {
  const { energyJ, phase } = draft.state;
  if (energyJ === undefined || (phase !== "idle" && phase !== "charging")) {
    return draft;
  }
  const next = stepEnergy(energyJ, delta);
  if (next === undefined) {
    return draft;
  }
  return selectEnergy(cancelCharge(draft, input), next);
}

/**
 * `100` or `200` (MA10, MA15): the energy is set; a charge, ready or holding discharges as
 * `Cancel` first and is not recharged (OQ-686).
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @param energyJ - The energy of the softkey.
 * @returns The draft.
 */
export function pressEnergySoftkey(
  draft: Draft,
  input: TherapyInput,
  energyJ: ManualEnergyJ,
): Draft {
  const { phase } = draft.state;
  const discharged = phase === "aborting" ? draft : cancelCharge(draft, input);
  return selectEnergy(discharged, energyJ);
}

/**
 * The shock attempt ends in the abort stage: the press at a bad impedance, or the end of a hold
 * (MA21, SY12).
 *
 * @param draft - The draft, in the ready stage or a hold.
 * @returns The draft in the abort stage; the timers of the hold stopped.
 */
export function beginAbort(draft: Draft): Draft {
  return emit(
    change(draft, { phase: "aborting", syncReleasing: false }),
    stopTherapyTimer("shockHold"),
    stopTherapyTimer("syncWindow"),
    stopTherapyTimer("syncDelay"),
    startTherapyTimer("shockAbort", SHOCK_ABORT_MS),
  );
}

/**
 * The Shock key in ready (MA18, MA21, C3-MAN-040, C3-MAN-041): held for 0.2 s with the impedance
 * `OK`, otherwise aborted after 0.5 s.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft; unchanged unless ready.
 */
export function pressShock(draft: Draft, input: TherapyInput): Draft {
  if (draft.state.phase !== "ready") {
    return draft;
  }
  return isImpedanceOk(input)
    ? emit(change(draft, { phase: "shockHold" }), startTherapyTimer("shockHold", SHOCK_HOLD_MS))
    : beginAbort(draft);
}

/**
 * The Shock key is released before 0.2 s: nothing is delivered and the device stays ready
 * (MA19, OQ-695).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function releaseShock(draft: Draft): Draft {
  if (draft.state.phase !== "shockHold") {
    return draft;
  }
  return emit(change(draft, { phase: "ready" }), stopTherapyTimer("shockHold"));
}

/**
 * The shock is delivered (MA20, SY11, SY14, C3-MAN-041, C3-SYN-012, C3-MAN-064): `defibrillate`,
 * the counter, the CPR timer, `Shock performed - Perform CPR` for 2.4 s, the resuming metronome and
 * the entry with the selected and the applied sync mode.
 *
 * @param draft - The draft, in a hold of the Shock key.
 * @param input - What the step looks at.
 * @param synchronized - The shock was released on a QRS.
 * @returns The draft.
 */
export function deliverShock(draft: Draft, input: TherapyInput, synchronized: boolean): Draft {
  const { energyJ, shockCount } = draft.state;
  if (energyJ === undefined) {
    return draft;
  }
  const shockNumber = shockCount + 1;
  const discharged = dischargeSilently(draft, input);
  return emit(
    restartCpr(
      change(discharged, {
        shockCount: shockNumber,
        shockTimesMs: withShockTime(draft.state.shockTimesMs, input.nowMs),
        note: "shockPerformed",
      }),
    ),
    { kind: "shock", energyJ, synchronized, shockNumber },
    startTherapyTimer("instrMsg", SHOCK_NOTE_MS),
    { kind: "raise", event: "metronome.resume" },
    { kind: "log", text: shockText(energyJ, input.syncMode, synchronized) },
  );
}

/**
 * The Async hold ends (MA20, C3-MAN-041, C3-MAN-064): the shock is delivered. If the impedance is
 * no longer `OK` the attempt is aborted instead (OQ-783).
 *
 * @param draft - The draft, in the shock hold.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function finishShockHold(draft: Draft, input: TherapyInput): Draft {
  if (draft.state.phase !== "shockHold") {
    return draft;
  }
  return isImpedanceOk(input) ? deliverShock(draft, input, false) : beginAbort(draft);
}

/**
 * The abort stage ends (MA22, C3-MAN-040): the internal discharge, `Shock aborted` for 3 s, the
 * CPR timer restart and the resuming metronome; nothing goes to the server and the counter stays.
 *
 * @param draft - The draft, in the abort stage.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function finishAbort(draft: Draft, input: TherapyInput): Draft {
  const { energyJ, phase } = draft.state;
  if (phase !== "aborting" || energyJ === undefined) {
    return draft;
  }
  const discharged = dischargeSilently(draft, input);
  return emit(
    restartCpr(change(discharged, { note: "shockAborted" })),
    startTherapyTimer("instrMsg", ABORT_NOTE_MS),
    { kind: "raise", event: "metronome.resume" },
    { kind: "log", text: noShockText(energyJ) },
  );
}

/**
 * The metronome resumes 10 s after ready without a shock (MA37, C3-CPR-015, OQ-702).
 *
 * @param draft - The draft.
 * @returns The draft; unchanged unless the charge is ready.
 */
export function resumeMetronomeAfterReady(draft: Draft): Draft {
  const { phase } = draft.state;
  return phase === "ready" || phase === "shockHold" || phase === "syncHold"
    ? emit(draft, { kind: "raise", event: "metronome.resume" })
    : draft;
}
