import { changeAed } from "./aed-draft.js";
import { chargeTimeMs } from "./charge-time.js";
import { emit } from "./therapy-draft.js";
import { startTherapyTimer, stopTherapyTimer } from "./therapy-effects.js";
import {
  CHARGE_DELAY_MS,
  DELIVER_PROMPT_MS,
  INTERNAL_DISCHARGE_MS,
  METRONOME_RESUME_MS,
  MINUTE_MS,
  VOICE_RESULT_DELAY_MS,
} from "./therapy-times.js";

import type { AedPhase, AedState } from "./aed-model.js";
import type { Draft } from "./therapy-draft.js";
import type { TherapyEffect, TherapyInput } from "./therapy-effects.js";

/** The preShock CPR of the setup: the number of compressions, or `undefined` for `none` (C3-SET-086). */
export function preShockCompressions(input: TherapyInput): number | undefined {
  const { preShockCprCompressions } = input.setup.defib;
  return preShockCprCompressions === "none" ? undefined : preShockCprCompressions;
}

/**
 * Schedules the charge 0.6 s after the end of the first shockable block, unless it is scheduled or
 * running already (AE13, AE14, AE16, AE17, C3-AED-043, OQ-671).
 *
 * @param draft - The draft in AED mode.
 * @returns The draft with the charge scheduled.
 */
export function scheduleCharge(draft: Draft): Draft {
  if (draft.state.aed?.charge !== "none") {
    return draft;
  }
  return emit(
    changeAed(draft, { charge: "pending" }),
    startTherapyTimer("chargeDelay", CHARGE_DELAY_MS),
  );
}

/** The states in which a scheduled charge starts: the analysis and the charge states that wait for the result or for the charge (AE54). */
const CHARGEABLE_PHASES: readonly AedPhase[] = ["analysing", "charging", "preShock"];

/**
 * Charging starts (AE54, C3-AED-043, C3-AED-044): the bar fills over t(E) for the AED energy, with
 * the rising tone when the setup asks for it. No `Charging` text appears (OQ-666).
 *
 * @param draft - The draft, with the charge scheduled.
 * @param input - What the step looks at.
 * @returns The draft with the charge running.
 */
export function startAedCharge(draft: Draft, input: TherapyInput): Draft {
  const { aed, aedEnergyJ } = draft.state;
  if (
    aed?.charge !== "pending" ||
    !CHARGEABLE_PHASES.includes(aed.phase) ||
    aedEnergyJ === undefined
  ) {
    return draft;
  }
  const durationMs = chargeTimeMs(aedEnergyJ, input.batteryLow);
  const tone: readonly TherapyEffect[] = input.setup.defib.chargingToneAed
    ? [{ kind: "tone", id: "tone-charging", on: true }]
    : [];
  return emit(
    changeAed(draft, { charge: "charging", chargeRun: { startedAtMs: input.nowMs, durationMs } }),
    startTherapyTimer("charge", durationMs),
    ...tone,
  );
}

/**
 * Readiness begins: the result is shockable and the charge is complete, whichever comes later
 * (C3-AED-045). The ready tone sounds until the shock or the discharge and the metronome resumes
 * 10 s after readiness without a shock (C3-AED-061, AE20, AE33).
 *
 * @param draft - The draft in AED mode.
 * @returns The draft; unchanged when readiness has begun already.
 */
export function beginReadiness(draft: Draft): Draft {
  if (draft.state.aed?.ready !== false) {
    return draft;
  }
  return emit(
    changeAed(draft, { ready: true }),
    { kind: "tone", id: "tone-ready", on: true },
    startTherapyTimer("metResume", METRONOME_RESUME_MS),
  );
}

/**
 * `aed.deliverShock` (AE15, AE19, AE22, C3-AED-046): `Deliver shock` with its voice 0.5 s later,
 * the ready tone, the 10 s for the metronome and the 30 s until the internal discharge.
 *
 * @param draft - The draft in AED mode.
 * @returns The draft in `aed.deliverShock`.
 */
export function enterDeliverShock(draft: Draft): Draft {
  return emit(
    beginReadiness(changeAed(draft, { phase: "deliverShock", holding: false })),
    { kind: "voice", id: "voice-deliver-shock", delayMs: VOICE_RESULT_DELAY_MS },
    startTherapyTimer("internalDischarge", INTERNAL_DISCHARGE_MS),
  );
}

/**
 * The charge is complete (AE19, AE20, AE22, C3-AED-045): in the analysis the energy waits for the
 * decision, after a shockable decision `Deliver shock` follows, and in the preShock CPR the ready
 * tone starts and `Deliver shock` follows when the CPR has ended.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft; unchanged when no charge runs.
 */
export function finishAedCharge(draft: Draft, input: TherapyInput): Draft {
  const { aed } = draft.state;
  if (aed?.charge !== "charging") {
    return draft;
  }
  const tone: readonly TherapyEffect[] = input.setup.defib.chargingToneAed
    ? [{ kind: "tone", id: "tone-charging", on: false }]
    : [];
  const charged = emit(changeAed(draft, { charge: "charged", chargeRun: undefined }), ...tone);
  return afterCharge(charged, aed);
}

/**
 * What the end of the charge starts in the state: `Deliver shock` after a shockable decision, the
 * ready tone in the preShock CPR (and `Deliver shock` when the CPR has ended), nothing while the
 * analysis still runs.
 */
function afterCharge(charged: Draft, aed: AedState): Draft {
  if (aed.phase === "charging" || (aed.phase === "preShock" && aed.preShock === "waiting")) {
    return enterDeliverShock(charged);
  }
  return aed.phase === "preShock" ? beginReadiness(charged) : charged;
}

/** The compression rate of the preShock CPR: the adult rate of the setup (C3-SET-100). */
function adultRate(input: TherapyInput): number {
  return input.setup.metronome.adultCompressionRatePerMin;
}

/**
 * `aed.preShock` (AE17, C3-AED-047, C3-AED-062, OQ-651): the CPR lasts (N + 1) x 60 / rate seconds
 * from the decision; with preShock `Metronome` the N compression tones follow at the adult rate.
 * If the charge is complete already, readiness begins now.
 *
 * @param draft - The draft in AED mode.
 * @param input - What the step looks at.
 * @param compressions - The number N of compressions.
 * @returns The draft in `aed.preShock`.
 */
export function enterPreShock(draft: Draft, input: TherapyInput, compressions: number): Draft {
  const rate = adultRate(input);
  const tones: readonly TherapyEffect[] = input.setup.defib.preShockCprMetronome
    ? [startTherapyTimer("preShockTock", Math.round(MINUTE_MS / rate))]
    : [];
  const entered = emit(
    changeAed(draft, { phase: "preShock", preShock: "cpr", preShockTones: 0 }),
    startTherapyTimer("preShock", Math.round(((compressions + 1) * MINUTE_MS) / rate)),
    ...tones,
  );
  return draft.state.aed?.charge === "charged" ? beginReadiness(entered) : entered;
}

/**
 * The compressions of the preShock CPR are over (AE21): the metronome line returns and
 * `Deliver shock` follows 0.3 s later.
 *
 * @param draft - The draft.
 * @returns The draft; unchanged outside the CPR stage of the preShock.
 */
export function finishPreShockCpr(draft: Draft): Draft {
  const { aed } = draft.state;
  if (aed?.phase !== "preShock" || aed.preShock !== "cpr") {
    return draft;
  }
  return emit(
    changeAed(draft, { preShock: "prompt" }),
    stopTherapyTimer("preShockTock"),
    startTherapyTimer("deliverPrompt", DELIVER_PROMPT_MS),
  );
}

/**
 * The 0.3 s after the preShock CPR are over (AE22): `Deliver shock` follows when the charge is
 * complete, otherwise at the end of the charge.
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function finishDeliverPrompt(draft: Draft): Draft {
  const { aed } = draft.state;
  if (aed?.phase !== "preShock" || aed.preShock !== "prompt") {
    return draft;
  }
  return aed.charge === "charged"
    ? enterDeliverShock(draft)
    : changeAed(draft, { preShock: "waiting" });
}

/**
 * One compression tone of the preShock CPR (AE55, C3-AED-062, OQ-652): also with the metronome
 * off; N tones are given.
 *
 * @param draft - The draft.
 * @param input - What the step looks at.
 * @returns The draft.
 */
export function onPreShockTone(draft: Draft, input: TherapyInput): Draft {
  const { aed } = draft.state;
  const compressions = preShockCompressions(input);
  if (aed?.phase !== "preShock" || aed.preShock !== "cpr" || compressions === undefined) {
    return draft;
  }
  if (aed.preShockTones >= compressions) {
    return draft;
  }
  const given = emit(changeAed(draft, { preShockTones: aed.preShockTones + 1 }), {
    kind: "tone",
    id: "tone-metronome",
    on: true,
  });
  return aed.preShockTones + 1 < compressions
    ? emit(given, startTherapyTimer("preShockTock", Math.round(MINUTE_MS / adultRate(input))))
    : given;
}
