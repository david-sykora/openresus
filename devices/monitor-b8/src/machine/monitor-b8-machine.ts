import { and } from "xstate";

import {
  BLACK_PHASE_MS,
  POWERING_DOWN_MS,
  POWER_FAIL_FLASH_HALF_MS,
  POWER_FAIL_MS,
  WELCOME_PHASE_MS,
} from "../power/boot-timeline.js";
import { createInitialContext } from "./context.js";
import { machineSetup } from "./machine-setup.js";

/** PW01, PW02, B8-PWR-003, B8-PWR-005: the switch-on press takes the profile in force, starts fresh and reports it. */
const SWITCH_ON = ["takeProfile", "markStart", "sendPowerOn"] as const;

/** PW11, B8-PWR-042: mains lost while switched on, with the effects of the switch-off. */
const LOSE_MAINS = ["applyMains", "switchOff", "sendPowerOff", "recordLoss"] as const;

/** PW13, PW14: mains is back in `powerFail`; the start-up follows `simulation.startMode` (B8-PWR-044, B8-PWR-045). */
const RESTART = {
  /** Less than 15 min after the loss the settings in force are kept (PW13). */
  kept: ["applyMains", "markStart", "sendPowerOn"],
  /** 15 min or more after the loss the profile in force applies (PW14). */
  reloaded: ["applyMains", "takeProfile", "markStart", "sendPowerOn"],
} as const;

/**
 * The MonitorB8 machine (03-power-and-setup, "Transitions"): the power states `noPower`, `standby`,
 * `starting` (the black phase and the welcome screen), `on` (with the `Powering Down` window as
 * `poweringDown`) and `powerFail` (with the alarm and the silenced state), the touch and knob input
 * of 01, the messages, the Not Implemented notice, the menu panel of 02 and the alarm system of 05
 * with its audio pause, and the 12-lead view of 10. The normal screen and the menus are drawn from
 * this machine.
 *
 * Create it with `createActor(monitorB8Machine, { input, clock })`, where `input` is a
 * `MachineInput` and `clock` the same injected clock.
 */
export const monitorB8Machine = machineSetup.createMachine({
  id: "monitorB8",
  context: ({ input }) => createInitialContext(input),
  initial: "init",
  on: {
    /** PW10, PW15, PW11: a mains change that no state acts on is only stored (B8-PWR-040). */
    "server.setMains": { actions: "applyMains" },
    /** PW17: the profile waits for the next switch-on; the simulation fields apply at once. */
    "setup.changed": { actions: "storePendingSetup" },
    /** The latest snapshot is kept in every state (04, "Server interface"). */
    "patient.updated": { actions: "storePatient" },
    /** B8-NBP-060: the armed failure is an instructor condition, handled in every power state. */
    "nibp.armFailure": { actions: "nibpArmFailure" },
  },
  states: {
    /** B8-PWR-002: a new device never starts by itself. */
    init: {
      always: [{ guard: "hasMains", target: "standby" }, { target: "noPower" }],
    },
    /** PW15, PW16, B8-PWR-004: the button, touch and the knob have no effect. */
    noPower: {
      on: {
        "server.setMains": { guard: "mainsReturns", target: "standby", actions: "applyMains" },
      },
    },
    standby: {
      on: {
        /** PW02, PW01 */
        "press.power": [
          {
            guard: "instantStart",
            target: "on",
            actions: [...SWITCH_ON, "announceStart"],
          },
          { target: "starting", actions: [...SWITCH_ON] },
        ],
        /** PW10 */
        "server.setMains": { guard: "mainsLost", target: "noPower", actions: "applyMains" },
      },
    },
    /** PW03 to PW05: the black phase, then the welcome screen; button, touch and knob have no effect. */
    starting: {
      initial: "black",
      on: {
        "server.setMains": { guard: "mainsLost", target: "powerFail", actions: [...LOSE_MAINS] },
      },
      states: {
        black: { after: { [BLACK_PHASE_MS]: "welcome" } },
        welcome: {
          after: {
            [WELCOME_PHASE_MS]: { target: "#monitorB8.on", actions: "announceStart" },
          },
        },
      },
    },
    /** The monitor is usable: button, touch and knob act as in 01 (B8-PWR-018). */
    on: {
      initial: "running",
      entry: ["startWaves", "startMonitoring", "startAlarms"],
      on: {
        "touch.press": { actions: "touchPress" },
        "touch.release": { actions: "touchRelease" },
        "knob.rotate": { actions: "knobRotate" },
        "knob.press": { actions: "knobPress" },
        "notice.show": { actions: "showNotice" },
        "key.home": { actions: ["closePanel", "closeTwelveLead"] },
        "window.open": { actions: ["closeTwelveLead", "panelEvent"] },
        "alarmsSetup.open": { actions: ["closeTwelveLead", "panelEvent"] },
        "panel.open": { actions: ["closeTwelveLead", "panelEvent"] },
        "twelveLead.open": { actions: "twelveLeadOpen" },
        "twelveLead.input": { actions: "twelveLeadInput" },
        "timer.l12Analysis": { actions: "twelveLeadAnalysisEnd" },
        "timer.l12Ready": { actions: "twelveLeadReady" },
        "panel.tab": { actions: "panelEvent" },
        "panel.activate": { actions: "panelEvent" },
        "panel.exit": { actions: "panelEvent" },
        "panel.listRow": { actions: "panelEvent" },
        "panel.listScroll": { actions: "panelEvent" },
        "panel.listDismiss": { actions: "panelEvent" },
        "panel.step": { actions: "panelEvent" },
        "timer.msg": { actions: "expireMessage" },
        "trainee.settingsChanged": { actions: ["storeTraineeSettings", "evaluateAlarms"] },
        "panel.valueSet": { actions: ["applyPanelValue", "evaluateAlarms"] },
        "patient.updated": { actions: ["patientUpdated", "twelveLeadObserve", "evaluateAlarms"] },
        "patient.qrs": { actions: ["patientQrs", "evaluateAlarms"] },
        "patient.pulseBeat": { actions: "patientPulse" },
        "patient.breathEnd": { actions: ["patientBreath", "evaluateAlarms"] },
        "monitor.wake": { actions: ["monitorWake", "evaluateAlarms"] },
        "alarm.wake": { actions: "evaluateAlarms" },
        "alarmLimits.auto": { actions: ["autoLimits", "evaluateAlarms"] },
        "alarmLimits.default": { actions: ["defaultLimits", "evaluateAlarms"] },
        "alarmLimits.undo": { actions: ["undoLimits", "evaluateAlarms"] },
        "audio.pauseKey": { actions: ["pauseKey"] },
        "audio.pauseAll5": { actions: ["pauseAllAudio"] },
        "audio.activateAll": { actions: ["storeAudioOffGroup", "activateAllAudible"] },
        "audio.groupSelect": { actions: ["storeAudioOffGroup", "evaluateAlarms"] },
        "nibp.startKey": { actions: ["nibpStartKey", "evaluateAlarms"] },
        "nibp.autoKey": { actions: ["nibpAutoKey", "evaluateAlarms"] },
        "nibp.statKey": { actions: ["nibpStatKey", "evaluateAlarms"] },
        "nibp.wake": { actions: ["nibpWake", "evaluateAlarms"] },
        "nibp.failNow": { actions: ["nibpFailNow", "evaluateAlarms"] },
        "server.setMains": { guard: "mainsLost", target: "powerFail", actions: [...LOSE_MAINS] },
      },
      states: {
        /** PW06 */
        running: { on: { "press.power": "poweringDown" } },
        /** PW07, PW08, PW09: the window waits 10 s for the second press; touch and knob act on the screen below. */
        poweringDown: {
          after: { [POWERING_DOWN_MS]: "running" },
          on: {
            "press.power": {
              target: "#monitorB8.standby",
              actions: ["switchOff", "sendPowerOff"],
            },
          },
        },
      },
    },
    /** PW12 to PW14: the power-fail alarm of the display. */
    powerFail: {
      initial: "alarm",
      on: {
        "server.setMains": [
          {
            guard: and(["mainsReturns", "withinRetention", "instantStart"]),
            target: "on",
            actions: [...RESTART.kept, "announceStart"],
          },
          {
            guard: and(["mainsReturns", "withinRetention"]),
            target: "starting",
            actions: [...RESTART.kept],
          },
          {
            guard: and(["mainsReturns", "instantStart"]),
            target: "on",
            actions: [...RESTART.reloaded, "announceStart"],
          },
          { guard: "mainsReturns", target: "starting", actions: [...RESTART.reloaded] },
        ],
      },
      states: {
        /** B8-PWR-043: the beeping and the flashing yellow light until a press, mains or 120 s. */
        alarm: {
          initial: "lit",
          entry: "startPowerFailTone",
          exit: "stopPowerFailTone",
          after: { [POWER_FAIL_MS]: "silent" },
          on: { "knob.press": "silent", "press.power": "silent" },
          states: {
            lit: { after: { [POWER_FAIL_FLASH_HALF_MS]: "unlit" } },
            unlit: { after: { [POWER_FAIL_FLASH_HALF_MS]: "lit" } },
          },
        },
        silent: {},
      },
    },
  },
});
