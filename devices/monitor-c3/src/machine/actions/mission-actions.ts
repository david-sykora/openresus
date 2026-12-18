import { assertEvent } from "xstate";

import { LINE_KEYS } from "../../messages/message-keys.js";
import { METRONOME_TIMER_NAMES } from "../../metronome/metronome-effects.js";
import { NIBP_TIMER_NAMES } from "../../nibp/nibp-effects.js";
import { PACER_TIMER_NAMES } from "../../pacer/pacer-effects.js";
import { TONE_IDS } from "../../sound/tone-table.js";
import { THERAPY_TIMER_NAMES } from "../../therapy/therapy-effects.js";
import { base } from "../base-setup.js";
import { STARTUP_TONE_DELAY_MS, RUN_TIME_MS, STATUS_PHASE_MS } from "../constants.js";
import { freshMissionContext } from "../context.js";
import { HOLD_KEYS } from "../keys.js";
import { startTimer } from "../timers.js";
import { messageTimerId } from "./message-actions.js";

import type { TimerName } from "../internal-events.js";

/**
 * The timers a mission starts and a switch-off stops (C3-PWR-027, MS07, SN10). `mainsDisplay`
 * stays: the power block follows mains also while the device is off (PW29), and `shutdown` is
 * started by the switch-off itself.
 */
const MISSION_TIMERS: readonly TimerName[] = [
  "onHold",
  "powerOffPrompt",
  "powerDown",
  "codeRetry",
  "highlight",
  "menu",
  "softkeyMenu",
  "statusPhase",
  "voiceDue",
  "voiceLength",
  "startupTone",
  "runTime",
  "leadOff",
  "hrFirst",
  "hrNoBeat",
  "heartFlash",
  "spo2Ready",
  "spo2Second",
  "co2Ready",
  "co2Update",
  ...NIBP_TIMER_NAMES,
  ...THERAPY_TIMER_NAMES,
  ...METRONOME_TIMER_NAMES,
  ...PACER_TIMER_NAMES,
  "ecg12Ready",
  "ecg12Analysis",
  "ecg12Connect",
  "ecg12Send",
  "ecg12Result",
  "ecg12Flash",
  ...HOLD_KEYS.map((key): TimerName => `hold.${key}`),
];

/** The start and the end of the regions of `on` (13-statechart, "Top level"). */
export const missionActions = {
  /** `patient.updated` while the device is off or starting: the snapshot is kept for the switch-on. */
  storePatient: base.assign(({ event }) => {
    assertEvent(event, "patient.updated");
    return { patient: event.snapshot };
  }),

  /**
   * PW10, PW11, PW24: the home screen is complete; the timers of the mission start: the remaining
   * running time every 10 s, the time block every 5 s and the start-up tone after 1.4 s (at once
   * after an instant start, C3-PWR-095).
   */
  startMissionTimers: base.enqueueActions(({ context, enqueue }) => {
    enqueue(startTimer("runTime", RUN_TIME_MS));
    enqueue(startTimer("statusPhase", STATUS_PHASE_MS));
    if (context.setup.simulation.startMode === "instant") {
      // C3-PWR-095: an instant start plays the start-up tone at once, not 1.4 s after the home screen.
      enqueue.raise({ type: "timer.startupTone" });
    } else {
      enqueue(startTimer("startupTone", STARTUP_TONE_DELAY_MS));
    }
  }),

  /**
   * PW14, PW18, PW28, X17, MS07, SN10: switching off ends every region. Menus, prompts, messages,
   * tones and voice end and every timer of the mission stops; the stop actions of the regions
   * come before `powerChanged { on: false }`, which the transition sends after the exit.
   */
  endMission: base.enqueueActions(({ context, enqueue }) => {
    for (const timer of MISSION_TIMERS) {
      enqueue.cancel(timer);
    }
    for (const key of LINE_KEYS) {
      enqueue.cancel(messageTimerId(key));
    }
    for (const id of TONE_IDS) {
      enqueue.emit({ type: "stopTone", id });
    }
    if (context.sound.voice.playing !== undefined) {
      enqueue.emit({ type: "stopVoice", id: context.sound.voice.playing });
    }
    enqueue.assign(freshMissionContext(context.setup));
  }),
};
