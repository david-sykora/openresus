import { assertEvent } from "xstate";

import type { MonitorD3Mode } from "@openresus/protocol";

import { FRESH_ALARMS } from "../../alarm/alarm-runtime.js";
import { INITIAL_ALARM_STATE } from "../../alarm/alarm-state.js";
import { IDLE_METRONOME } from "../../metronome/metronome-step.js";
import { FRESH_NIBP } from "../../nibp/nibp-model.js";
import { COUNTDOWN_START } from "../../power/timeline.js";
import { rowIdsOf } from "../../screen/mode-layout.js";
import { FRESH_THERAPY } from "../../therapy/therapy-model.js";
import { modeEnteredAt } from "../access.js";
import { base } from "../base-setup.js";
import { wallOffsetOf } from "../context.js";
import { neighbourOf } from "../mode-knob.js";
import { sessionTimeOf } from "../session-time.js";
import { initialTraineeSettings } from "../trainee-settings.js";

import type { RowId } from "../../screen/mode-layout.js";
import type { ContextArgs, MachineContext, RowOrigins } from "../context.js";
import type { MonitorD3Event } from "../events.js";

/** The sound the start-up requests once at the lamp-test start (D3-PWR-010, D3-PWR-019). */
export const STARTUP_TONE_ID = "tone-startup";

/** The mode the device runs at the switch-on or restart: Monitor mode while the access asks (D3-PWR-070, D3-SCR-118). */
function modeRunAtKnob(context: MachineContext): MonitorD3Mode {
  return modeEnteredAt(context.knob, context.profile) ?? "monitor";
}

/** The origins of the rows a mode shows: a row that was shown before keeps its origin, the others start now. */
function originsOf(rows: readonly RowId[], previous: RowOrigins, nowMs: number): RowOrigins {
  return Object.fromEntries(
    rows.map((id) => {
      const { [id]: origin } = previous;
      return [id, origin ?? nowMs];
    }),
  );
}

/**
 * The mode a restart of the rows enters: the mode of the granted access, or the mode the device
 * runs after a turn to a position, which is Monitor mode when the access asks first (D3-PWR-070);
 * none for a turn to `off`, which enters no mode.
 */
function entryModeOf(context: MachineContext, event: MonitorD3Event): MonitorD3Mode | undefined {
  if (event.type === "access.granted") {
    return event.mode;
  }
  assertEvent(event, "knob.changed");
  return modeEnteredAt(event.position, context.profile);
}

/** The actions of the power model (03-power-and-setup, "Transitions"). */
export const powerActions = {
  /** KN01, D3-CTL-065: the position is stored at once and handed over to the regions. */
  knobTurned: base.enqueueActions(({ event, enqueue }) => {
    assertEvent(event, "modeKnob.turn");
    enqueue.assign({ knob: event.position });
    enqueue.raise({ type: "knob.changed", position: event.position });
  }),

  /** D3-CTL-061, D3-CTL-063: a rotate is a turn to the neighbouring position; beyond the ends it does nothing. */
  knobRotated: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "modeKnob.rotate");
    const position = neighbourOf(context.knob, event.delta);
    if (position !== undefined) {
      enqueue.raise({ type: "modeKnob.turn", position });
    }
  }),

  /** PW01, PW13, D3-PWR-090: a pending profile becomes the one in force and the trainee's changes are discarded. */
  takeProfile: base.assign(({ context }) => {
    const profile = context.pending?.profile ?? context.profile;
    return {
      profile,
      profileId: context.pending?.profileId ?? context.profileId,
      pending: undefined,
      traineeSettings: initialTraineeSettings(profile),
    };
  }),

  /** PW01, PW13, PW15: a new mission: the runtime starts at the turn (D3-PWR-090) and so do the waveform rows (D3-SCR-118). */
  startMission: base.assign(({ context }) => ({
    missionStartedAt: context.clock.now(),
    wallOffsetMs: wallOffsetOf(context),
    rowOrigins: originsOf(
      rowIdsOf(modeRunAtKnob(context), context.profile.manual.monitorPara),
      {},
      context.clock.now(),
    ),
    lossAt: undefined,
    depletedOff: false,
    // D3-NBP-017, D3-PWR-090: the results and the cycle of the mission before are gone; the armed
    // failure stays.
    nibp: FRESH_NIBP,
    // D3-PWR-090: the alarm states, the shock counter, sync and the metronome start fresh.
    alarmState: INITIAL_ALARM_STATE,
    alarms: FRESH_ALARMS,
    // The forced decision is the instructor's condition: it survives a new mission until a decision
    // consumes it.
    therapy: { ...FRESH_THERAPY, override: context.therapy.override },
    metronome: IDLE_METRONOME,
  })),

  /**
   * KN10, PW06, PW10, D3-SCR-118: every entry into a mode other than the switch-on shows the rows of
   * the new mode, the ones it adds created at this time. The entry is a turn of the knob (`knob.changed`:
   * a mode change KN10, a turn during the start-up PW06, a turn back during the switch-off countdown PW10)
   * or the grant of a manual therapy access (`access.granted`, D3-PWR-072).
   */
  restartRows: base.assign(({ context, event }) => {
    const mode = entryModeOf(context, event);
    return mode === undefined
      ? {}
      : {
          rowOrigins: originsOf(
            rowIdsOf(mode, context.profile.manual.monitorPara),
            context.rowOrigins,
            context.clock.now(),
          ),
        };
  }),

  /** PW14, D3-PWR-031: the loss time is kept for the retention rule (D3-PWR-034). */
  recordLoss: base.assign(({ context }) => ({ lossAt: context.clock.now() })),

  /** PW18: a turn to `off` ends the restart rights (D3-PWR-032). */
  clearLoss: base.assign({ lossAt: undefined, depletedOff: false }),

  /** PW21, D3-PWR-047: the switch-off was the automatic one. */
  markDepletedOff: base.assign({ depletedOff: true }),

  /**
   * PW03, D3-PWR-013: the mode the device was switched on into, at the end of the start-up (D3-PWR-015): the mode it
   * actually runs, Monitor mode while the access asks (D3-PWR-004, D3-PWR-071), so the alarm system starts by its rules.
   */
  rememberSwitchOnMode: base.assign(({ context }) => ({ switchOnMode: modeRunAtKnob(context) })),

  /** PW08: the count starts at `10 s`. */
  startCountdown: base.assign({ countdown: COUNTDOWN_START }),

  /** PW09: the count falls by one. */
  decrementCountdown: base.assign(({ context }) => ({ countdown: context.countdown - 1 })),

  /** PW05, D3-PWR-013: the lamp test is over; the alarm system starts on this event. */
  raiseLampTestDone: base.enqueueActions(({ context, enqueue }) => {
    enqueue.raise({ type: "lampTest.done", switchOnMode: context.switchOnMode });
  }),

  /** `send:powerChanged { on: true }` at the switch-on turn and at the automatic restart (D3-PWR-003, D3-PWR-033). */
  sendPowerOn: ({ context }: ContextArgs): void => {
    context.sendAction({ type: "powerChanged", on: true, at: sessionTimeOf(context.clock) });
  },

  /** `send:powerChanged { on: false }`, the last action of a switch-off (D3-PWR-025). */
  sendPowerOff: ({ context }: ContextArgs): void => {
    context.sendAction({ type: "powerChanged", on: false, at: sessionTimeOf(context.clock) });
  },

  /** PW03, D3-PWR-019: `tone-startup` once when the main screen appears. */
  announceStart: ({ context }: ContextArgs): void => {
    context.sound.play(STARTUP_TONE_ID, context.profile.alarms.volume);
  },

  /** PW11, PW14, D3-PWR-025, D3-PWR-031: every sound stops. */
  stopAllSounds: ({ context }: ContextArgs): void => {
    context.sound.stopAll();
  },
};
