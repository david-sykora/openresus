import { assertEvent } from "xstate";

import { MAXIMUM_GAIN } from "../../sound/gain.js";
import {
  L12_ANALYSIS_TIMER_ID,
  L12_READY_TIMER_ID,
} from "../../twelve-lead/twelve-lead-constants.js";
import { withoutPatient, withoutView } from "../../twelve-lead/twelve-lead-state.js";
import { ALARM_WAKE_ID } from "../alarm-store.js";
import { base } from "../base-setup.js";
import { FRESH_VALUES } from "../context.js";
import { MONITOR_WAKE_ID } from "../monitoring-schedule.js";
import { NIBP_WAKE_ID } from "../nibp-store.js";
import { sessionTimeOf } from "../session-time.js";
import { messageTimerId } from "../timers.js";

import type { MachineContext } from "../context.js";

/** The settings of the profile in force: a pending profile becomes the one in force (B8-PWR-005). */
function profileTaken(context: MachineContext): Partial<MachineContext> {
  const profile = context.pending?.profile ?? context.profile;
  return {
    profile,
    profileId: context.pending?.profileId ?? context.profileId,
    settings: profile,
    apneaAlarmOn: true,
    pending: undefined,
    twelveLead: withoutPatient(context.twelveLead),
  };
}

/** The actions of the power model (03-power-and-setup, "Transitions"). */
export const powerActions = {
  /** PW01, PW02, PW14, B8-PWR-005: the profile in force is taken and the trainee's changes are discarded. */
  takeProfile: base.assign(({ context }) => profileTaken(context)),

  /** PW01, PW02, PW13, PW14, B8-PWR-006: fresh values and the start time of the welcome bar. */
  markStart: base.assign(({ context }) => ({
    ...FRESH_VALUES,
    twelveLead: withoutView(context.twelveLead),
    startedAt: context.clock.now(),
    lossAt: undefined,
  })),

  /** `send:powerChanged { on: true }` at the switch-on press and at the automatic restart (B8-PWR-003, B8-PWR-044). */
  sendPowerOn: base.emit(({ context }) => ({
    type: "sendAction",
    action: { type: "powerChanged", on: true, at: sessionTimeOf(context.clock) },
  })),

  /** `send:powerChanged { on: false }`, the last effect of a switch-off (B8-PWR-025, B8-PWR-042). */
  sendPowerOff: base.emit(({ context }) => ({
    type: "sendAction",
    action: { type: "powerChanged", on: false, at: sessionTimeOf(context.clock) },
  })),

  /** PW02, PW04, PW13, PW14: `tone:tone-startup` once when the normal screen appears (B8-PWR-015, B8-PWR-016). */
  announceStart: base.emit({ type: "playTone", id: "tone-startup", gain: MAXIMUM_GAIN }),

  /**
   * The effects of a switch-off (B8-PWR-025, B8-MSG-011, B8-SND-018): every tone stops, the
   * notice and every other message end, menus and focus are gone, a running NIBP measurement and
   * the NIBP cycle stop without a device action.
   */
  switchOff: base.enqueueActions(({ context, enqueue }) => {
    for (const entry of context.messages.entries) {
      enqueue.cancel(messageTimerId(entry.key));
    }
    enqueue.cancel(MONITOR_WAKE_ID);
    enqueue.cancel(NIBP_WAKE_ID);
    enqueue.cancel(ALARM_WAKE_ID);
    enqueue.cancel(L12_ANALYSIS_TIMER_ID);
    enqueue.cancel(L12_READY_TIMER_ID);
    enqueue.assign({ ...FRESH_VALUES, twelveLead: withoutView(context.twelveLead) });
    enqueue.emit({ type: "stopAllTones" });
  }),

  /** PW02, PW04, PW13, PW14: the sweeps of the waveform fields start at the left edge when the normal screen appears (B8-PWR-017, B8-SCR-033). */
  startWaves: base.assign(({ context }) => ({ wavesStartedAt: context.clock.now() })),

  /** PW11: the loss time is remembered (B8-PWR-042). */
  recordLoss: base.assign(({ context }) => ({ lossAt: context.clock.now() })),

  /** PW11: `tone:tone-power-fail` continuous at the device maximum (B8-SND-017). */
  startPowerFailTone: base.emit({ type: "playTone", id: "tone-power-fail", gain: MAXIMUM_GAIN }),

  /** PW12, PW13: the beeping stops. */
  stopPowerFailTone: base.emit({ type: "stopTone", id: "tone-power-fail" }),

  /** PW10, PW11, PW13, PW15: mains changed (B8-PWR-040); an instructor's condition wins over the profile. */
  applyMains: base.assign(({ context, event }) => {
    assertEvent(event, "server.setMains");
    return {
      mains: event.on,
      mainsConditionSet: context.mainsConditionSet || event.source === "instructor",
    };
  }),

  /**
   * PW17, B8-SET-001, B8-SET-002: the profile waits for the next switch-on; the fields of the group
   * `simulation` apply at once, and mains with them unless the instructor set the condition.
   */
  storePendingSetup: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "setup.changed");
    const { simulation } = event.profile;
    enqueue.assign({
      pending: { profileId: event.profileId, profile: event.profile },
      profile: { ...context.profile, simulation },
      settings: { ...context.settings, simulation },
    });
    if (!context.mainsConditionSet && simulation.mains !== context.mains) {
      enqueue.raise({ type: "server.setMains", on: simulation.mains, source: "profile" });
    }
  }),
};
