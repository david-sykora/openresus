import { toggledSource } from "../monitoring/index.js";
import {
  DEFAULT_MESSAGE_MS,
  PACER_ALARM_REPEAT_MS,
  PACER_PULSE_HISTORY_MS,
  PACING_STOPPED_MS,
} from "./constants.js";
import { initialPacer } from "./pacer-context.js";
import {
  ALARM_REPEAT_TIMER_ID,
  PACING_SET_TIMER_ID,
  PULSE_TIMER_ID,
  cancelled,
  emitted,
  logged,
  raised,
  restarted,
  slotTimer,
  unchanged,
  withReport,
} from "./pacer-result.js";
import { lastAcceptedBeatMs, sensedIntrinsicOnsets } from "./pacer-sense.js";
import { effectiveModeOf, intervalOf } from "./pacer-state.js";
import {
  skipLateSlots,
  slotTimeMs,
  slotsAfterBeat,
  slotsAfterSlot,
  slotsAtStart,
} from "./pacer-timing.js";
import { ecgSourceOnChannel1 } from "./sync-sensing.js";

import type { MachineContext } from "./context.js";
import type { NoElectrodesCause, PacerContext, PacerPulse } from "./pacer-context.js";
import type { PacerResult } from "./pacer-result.js";
import type { PacerSlots } from "./pacer-timing.js";

/**
 * The steps of the pacer that start it, run its pulse grid and stop it (13-statechart, PC01 to
 * PC04, PC16 to PC19, PC21 to PC29). Pure functions of the machine context.
 */

/** The pulses of the history that are still read. */
function recent(pulses: readonly PacerPulse[], nowMs: number): readonly PacerPulse[] {
  return pulses.filter((pulse) => pulse.atMs >= nowMs - PACER_PULSE_HISTORY_MS);
}

/**
 * PC01, PC03: PACER turns the pacer on. Rate, current and mode start at the setup values, the
 * epoch is now. With the pads off the current is 0 and the panel `Connect electrodes` shows with
 * `tone-alert` and without the alarm sequence of PC21. Channel 1 `Paddles` becomes `II`.
 *
 * @param cause - `pads` when the pads are off the patient; `undefined` when they are on.
 * @returns The step.
 */
export function startPacing(cause: "pads" | undefined): (context: MachineContext) => PacerResult {
  return (context) => {
    const nowMs = context.clock.now();
    const setup = initialPacer(context.setup);
    const pacer: PacerContext = {
      ...setup,
      on: true,
      currentMa: cause === "pads" ? 0 : setup.currentMa,
      cause,
      ...slotsAtStart(nowMs),
      checkedUntilMs: nowMs,
      pulses: recent(context.pacer.pulses, nowMs),
      lastPulseAtMs: context.pacer.lastPulseAtMs,
      reported: context.pacer.reported,
    };
    const paddles = context.settings.channel1 === "paddles";
    // The report already shows the mode that channel 1 will have after `ecg.leadII`.
    const afterSwitch: MachineContext = paddles
      ? { ...context, settings: { ...context.settings, channel1: toggledSource("paddles") } }
      : context;
    return withReport(afterSwitch, {
      pacer,
      effects: [
        ...(cause === "pads" ? [emitted({ type: "playTone", id: "tone-alert" })] : []),
        ...(paddles ? [raised({ type: "ecg.leadII" })] : []),
        ...(context.menu?.id === "cpr" ? [raised({ type: "menu.close" })] : []),
        ...(pacer.currentMa > 0 ? [logged(context, "Pacing Started")] : []),
        ...slotTimer(pacer, nowMs),
      ],
    });
  };
}

/**
 * Exit of `pacer.on` (PC18, PC19, PC25, power off): the timers stop and `pacingChanged` reports
 * the pacer off with the last values. Rate, current and mode stay for the status.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function stopPacing(context: MachineContext): PacerResult {
  const pacer: PacerContext = {
    ...context.pacer,
    on: false,
    paused: false,
    cause: undefined,
    dialogLabel: "rate",
  };
  return withReport(context, {
    pacer,
    effects: [
      cancelled(PULSE_TIMER_ID),
      cancelled(ALARM_REPEAT_TIMER_ID),
      cancelled(PACING_SET_TIMER_ID),
    ],
  });
}

/**
 * PC18: PACER turns the pacer off; no message stays (OQ-151), a `Pacing Stopped` of the pads-off case goes (OQ-159).
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function stoppedByPacer(context: MachineContext): PacerResult {
  return {
    pacer: context.pacer,
    effects: [
      raised({ type: "msg.remove", key: "pacingStopped" }),
      logged(context, "Pacing Stopped"),
    ],
  };
}

/**
 * PC19, PC25: CHARGE or ANALYZE stops the pacing; `Pacing Stopped` shows for 6 s (OQ-339).
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function stoppedByTherapy(context: MachineContext): PacerResult {
  return {
    pacer: context.pacer,
    effects: [
      raised({ type: "msg.add", key: "pacingStopped", durationMs: PACING_STOPPED_MS }),
      logged(context, "Pacing Stopped"),
    ],
  };
}

function afterSlot(context: MachineContext, slots: PacerSlots, slotMs: number): PacerContext {
  const { pacer } = context;
  const delivers = pacer.currentMa > 0;
  const pulse: PacerPulse = {
    atMs: slotMs,
    captured: context.patient?.flags.pacingCaptured === true,
  };
  return {
    ...pacer,
    ...slotsAfterSlot(slots),
    checkedUntilMs: slotMs,
    pulses: delivers ? [...recent(pacer.pulses, slotMs), pulse] : pacer.pulses,
    lastEventMs: delivers ? slotMs : pacer.lastEventMs,
    lastPulseAtMs: delivers ? slotMs : pacer.lastPulseAtMs,
  };
}

/**
 * PC16, PC17: the next slot of the pulse grid. In demand mode a sensed intrinsic beat outside the
 * refractory period inhibits the pulse and moves the epoch to its onset; the pure sensing
 * function decides, not the arrival of `qrs.detected`. Otherwise a pulse is delivered
 * (nothing at 0 mA) and the next slot is one escape interval after the epoch.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function serveSlot(context: MachineContext): PacerResult {
  const { pacer } = context;
  if (!pacer.on) {
    return unchanged(context);
  }
  const nowMs = context.clock.now();
  const slots = skipLateSlots(pacer, intervalOf(pacer), nowMs);
  const slotMs = slotTimeMs(slots, intervalOf(pacer));
  const beatMs =
    effectiveModeOf(context) === "demand" && ecgSourceOnChannel1(context)
      ? lastAcceptedBeatMs(
          sensedIntrinsicOnsets(context, pacer.checkedUntilMs + 1, slotMs + 1),
          pacer.lastEventMs,
          pacer.rateBpm,
          pacer.paused,
        )
      : undefined;
  const next: PacerContext =
    beatMs === undefined
      ? afterSlot(context, slots, slotMs)
      : { ...pacer, ...slotsAfterBeat(beatMs), lastEventMs: beatMs, checkedUntilMs: slotMs };
  return { pacer: next, effects: slotTimer(next, nowMs) };
}

/**
 * PC21, PC26: the pads or the therapy cable are lost while pacing. The current is 0, the rate
 * stays; `Pacing Stopped` shows, `tone-priority3` plays and repeats every 30 s while the current is 0.
 *
 * @param cause - What was lost.
 * @returns The step.
 */
export function electrodesOff(cause: NoElectrodesCause): (context: MachineContext) => PacerResult {
  return (context) =>
    withReport(context, {
      pacer: { ...context.pacer, currentMa: 0, cause },
      effects: [
        raised({ type: "msg.add", key: "pacingStopped" }),
        emitted({ type: "playTone", id: "tone-priority3" }),
        ...restarted(ALARM_REPEAT_TIMER_ID, "timer.alarmRepeat", PACER_ALARM_REPEAT_MS),
      ],
    });
}

/**
 * PC22, PC27: the pads or the cable are back. The panel closes and the sequence that is playing
 * is silenced; the repeat keeps running while the current is 0.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function electrodesBack(context: MachineContext): PacerResult {
  return {
    pacer: { ...context.pacer, cause: undefined },
    effects: [emitted({ type: "stopTone", id: "tone-priority3" })],
  };
}

/**
 * PC28: the electrodes-off sequence repeats while the current is 0, the pads on or off.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function repeatElectrodesTone(context: MachineContext): PacerResult {
  if (context.pacer.currentMa > 0) {
    return unchanged(context);
  }
  return {
    pacer: context.pacer,
    effects: [
      emitted({ type: "playTone", id: "tone-priority3" }),
      ...restarted(ALARM_REPEAT_TIMER_ID, "timer.alarmRepeat", PACER_ALARM_REPEAT_MS),
    ],
  };
}

/**
 * PC29: rate and current stayed unchanged for 10 s; `Pacing Set` is logged once when the current is above 0.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function pacingSettled(context: MachineContext): PacerResult {
  return context.pacer.currentMa > 0
    ? { pacer: context.pacer, effects: [logged(context, "Pacing Set")] }
    : unchanged(context);
}

/**
 * PC23, PC24, ON: a key that is refused while pacing gives `tone-alert` and `Pacing in Progress` for 3 s.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function refuseKey(context: MachineContext): PacerResult {
  return {
    pacer: context.pacer,
    effects: [
      emitted({ type: "playTone", id: "tone-alert" }),
      raised({ type: "msg.add", key: "pacingInProgress", durationMs: DEFAULT_MESSAGE_MS }),
    ],
  };
}

/**
 * PC02: PACER without a usable therapy cable gives `tone-alert` and asks the Manual mode for `Connect cable` (TH116).
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function needsCable(context: MachineContext): PacerResult {
  return {
    pacer: context.pacer,
    effects: [
      emitted({ type: "playTone", id: "tone-alert" }),
      raised({ type: "pacer.needsCable" }),
    ],
  };
}

/**
 * PC14, PC15: the effective mode changed; `pacingChanged` reports it unless the same values were sent already.
 *
 * @param context - The machine context.
 * @returns The step.
 */
export function reportChange(context: MachineContext): PacerResult {
  return withReport(context, unchanged(context));
}
