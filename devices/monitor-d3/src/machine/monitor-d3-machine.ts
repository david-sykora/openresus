import { and, stateIn } from "xstate";

import { createInitialContext } from "./context.js";
import { aedHandlers, inputHandlers, manualHandlers, pacerHandlers } from "./input-handlers.js";
import { machineSetup } from "./machine-setup.js";
import { BATTERY_REGION, MARK_REGION, NOTICE_REGION } from "./small-regions.js";

/** PW01, D3-PWR-003, D3-PWR-090: the switch-on turn takes the profile, starts a mission and reports it. */
const SWITCH_ON = ["takeProfile", "startMission", "sendPowerOn"] as const;

/** PW15, D3-PWR-034: a restart less than 60 s after a loss keeps the settings in force and the profile pending. */
const RESTART_KEPT = ["startMission", "sendPowerOn"] as const;

/** PW14, D3-PWR-025, D3-PWR-031: the stop actions come first, `powerChanged { on: false }` is the last action. */
const LOSS_OF_POWER = ["stopAllSounds", "alarmsPowerOff", "recordLoss", "sendPowerOff"] as const;

/** PW14 in the closing phase, where `powerChanged { on: false }` has been sent already (D3-PWR-023). */
const LOSS_IN_CLOSING = ["stopAllSounds", "alarmsPowerOff", "recordLoss"] as const;

/** The mode region is in Monitor mode: a turn that asks for access, or turns back to Monitor, does not leave it (PW24). */
const IN_MONITOR = stateIn("#monitorD3.on.mode.monitor");

/** The target of a cancelled switch-off and of the start of a mode change from the countdown (PW10). */
const ON_RUNNING = "#monitorD3.on.phase.running";

/**
 * The MonitorD3 machine (03-power-and-setup, "Transitions"): the power region `off`, `noPower`,
 * `starting`, `on` and `shuttingDown` (`countdown`, `closing`), and inside `on` the regions `phase`
 * (the lamp test, then `running`), `mode` (`monitor`, `manual`, `pacer`, `aed`, whose entry and
 * exit lists hold the actions of the modes), `notice` (the Not Implemented notice, 3.0 s) and
 * `battery` (the depleted condition with its 180 s).
 *
 * Create it with `createActor(monitorD3Machine, { input, clock })`, where `input` is a
 * `MachineInput` and `clock` the same injected clock.
 */
export const monitorD3Machine = machineSetup.createMachine({
  id: "monitorD3",
  context: ({ input }) => createInitialContext(input),
  initial: "off",
  on: {
    /** KN01: the position is stored at once and handed to the power and mode regions. */
    "modeKnob.turn": { guard: "positionDiffers", actions: "knobTurned" },
    "modeKnob.rotate": { guard: "canRotate", actions: "knobRotated" },
    /** PW22, D3-PWR-040: a condition applies at once in every state; the eventless transitions follow it. */
    "server.setBattery": { actions: "applyBattery" },
    "server.setMains": { actions: "applyMains" },
    "server.setTherapyCable": { actions: ["cableChanged", "applyTherapyCable"] },
    /** D3-AED-034: the instructor's forced decision is kept by the device in every power state and consumed by a decision. */
    "server.forceDecision": { actions: "storeDecisionOverride" },
    /** PW23: the profile waits for the next switch-on; the simulation fields apply at once. */
    "setup.changed": { actions: "storePendingSetup" },
    /** The latest snapshot is kept in every power state; the channels look at it while the main screen shows (04, "Server interface"). */
    "patient.updated": { actions: ["aedPatientChanged", "patientUpdated", "nibpPatientChanged"] },
    /** D3-NBP-040: the armed failure is an instructor condition in every power state; `failNibpNow` does nothing while no measurement runs. */
    "nibp.armFailure": { actions: "nibpArmFailure" },
    "nibp.failNow": { actions: "nibpFailNow" },
  },
  /** D3-PWR-062: the start and the end of the `ledService` flashing are noted in the context. */
  always: [
    { guard: "serviceStarts", actions: "startServiceFlash" },
    { guard: "serviceEnds", actions: "stopServiceFlash" },
    /** AP05, D3-ALM-134: a due pause ends in the settling path, so no event can lose its end. */
    {
      guard: "pauseDue",
      actions: { type: "applyAlarmTrigger", params: { trigger: "timer.pause" } },
    },
    { guard: "alarmsUnsettled", actions: "settleAlarms" },
    { guard: "alarmSignalsUnsettled", actions: "settleAlarmSignals" },
  ],
  states: {
    /** D3-PWR-002, D3-PWR-036: a new device never starts by itself and nothing switches it on while the knob is at `off`. */
    off: {
      on: {
        "knob.changed": [
          {
            guard: and(["changedToMode", "power"]),
            target: "starting",
            actions: [...SWITCH_ON],
          },
          /** PW02, D3-PWR-035: a turn to a mode without power waits, nothing visible. */
          { guard: "changedToMode", target: "noPower" },
        ],
      },
    },
    /** PW02, D3-PWR-031, D3-PWR-032: the knob position changes and nothing else. */
    noPower: {
      /** PW15 to PW17, D3-PWR-033: power returns with the knob at a mode. */
      always: [
        { guard: "restartsKept", target: "starting", actions: [...RESTART_KEPT] },
        { guard: "restartsFresh", target: "starting", actions: [...SWITCH_ON] },
      ],
      on: {
        /** PW18: a turn to `off` gives `off` and no restart. */
        "knob.changed": {
          guard: { type: "changedTo", params: { position: "off" } },
          target: "off",
          actions: "clearLoss",
        },
      },
    },
    /** PW01 to PW07: the splash for 2.0 s; keys and soft keys do nothing (D3-PWR-014). */
    starting: {
      always: { guard: "powerLost", target: "noPower", actions: [...LOSS_OF_POWER] },
      after: {
        /** PW03: the main screen of the knob's mode (D3-PWR-015), `tone-startup`, the lamp test. */
        "timer.boot": {
          target: "on",
          actions: ["rememberSwitchOnMode", "announceStart"],
        },
      },
      on: {
        /**
         * PW07: a turn to `off` abandons the start-up at once, without countdown. PW06: a turn to a mode
         * stores the position (D3-PWR-015 shows the mode of the knob at the end) and settles the rows
         * of the screen to that mode: rows the old mode also showed keep their origin, the others
         * start at the turn (D3-SCR-118).
         */
        "knob.changed": [
          {
            guard: { type: "changedTo", params: { position: "off" } },
            target: "off",
            actions: "sendPowerOff",
          },
          { guard: "changedToMode", actions: "restartRows" },
        ],
      },
    },
    on: {
      type: "parallel",
      /** A switch-on starts with no focus and nothing in edit. */
      entry: "resetInput",
      /** PW14, D3-PWR-031: loss of power while switched on. */
      always: { guard: "powerLost", target: "noPower", actions: [...LOSS_OF_POWER] },
      on: {
        /** PW08, D3-PWR-020: a turn to `off` starts the switch-off delay; leaving `on` runs the exit lists of the mode. */
        "knob.changed": {
          guard: { type: "changedTo", params: { position: "off" } },
          target: "#monitorD3.shuttingDown.countdown",
          actions: ["startCountdown", "alarmsPowerOff", "resetInput"],
        },
        /** D3-PWR-091: the trainee's settings are replaced as a whole; the channels look again with them (D3-ECG-050). */
        "trainee.settingsChanged": { actions: "storeTraineeSettings" },
        /** D3-ECG-041, D3-ECG-071: a QRS of the server rhythm counts, draws the heart and plays `tone-qrs`. */
        "patient.qrs": { actions: ["patientQrs", "syncQrs", "pacerQrs"] },
        /** D3-SPO-011, D3-SPO-012, D3-ECG-072: a pleth pulse redraws the perfusion bar and plays `tone-pulse`. */
        "patient.pulse": { actions: "patientPulse" },
        /** D3-CO2-004, D3-CO2-006, D3-CO2-007: the end of an exhalation gives the CO2 values. */
        "patient.breathEnd": { actions: "patientBreathEnd" },
        /** EC08 to EC10: the next edge of a channel is due. */
        "monitor.wake": { actions: "monitorWake" },
        /** NB05 to NB11, NB15, NB16: the next event of the NIBP is due. */
        "nibp.wake": { actions: "nibpWake" },
        /** D3-NBP-015, D3-NBP-016, NB04: `NIBP STAT` selected in `NIBP Setup`. */
        "nibp.stat": { actions: "nibpStat" },
        /** D3-ECG-092, D3-ECG-050, EC07: a relearn without an HR hold. */
        "ecg.relearn": { actions: "relearnWithoutHold" },
        "ecg.shockDelivered": { actions: "relearnWithoutHold" },
        /** The next event of the therapy (charge done, the auto disarm, a repeat, a message end, a synchronised delivery) and of the metronome is due (07, 08). */
        "therapy.wake": { actions: "therapyWake" },
        "metronome.start": { actions: "metronomeStart" },
        "metronome.stop": { actions: "metronomeStop" },
        "metronome.wake": { actions: "metronomeWake" },
        /** D3-PWR-081, D3-PWR-082: a confirmed different category goes through the same event. */
        "category.set": { guard: "categoryDiffers", actions: "applyCategory" },
        /** AP05, D3-ALM-134, D3-ALM-007: the wake-up only makes sure an event comes (and sets itself again when it is early); the eventless transitions above do the work. */
        "alarm.wake": { actions: "alarmWake" },
        "alarm.resetPressed": { actions: "alarmResetKey" },
        "alarm.volumeSet": { actions: "alarmVolumeSet" },
        /** D3-ALM-200 to D3-ALM-208: `Auto Limits` changes the settings in force; the settling evaluates every alarm at once. */
        "alarm.autoLimits": { actions: "alarmAutoLimits" },
      },
      states: {
        /** PW03 to PW05: the lamp test, yellow 1.0 s, red 1.0 s, then the alarm system starts (D3-PWR-012, D3-PWR-013). */
        phase: {
          initial: "lampTest",
          states: {
            lampTest: {
              initial: "yellow",
              states: {
                yellow: { after: { "timer.lamp": "red" } },
                red: {
                  after: {
                    "timer.lamp": {
                      target: "#monitorD3.on.phase.running",
                      actions: [
                        "raiseLampTestDone",
                        { type: "applyAlarmTrigger", params: { trigger: "lampTest.end" } },
                      ],
                    },
                  },
                },
              },
            },
            running: {},
          },
        },
        /**
         * KN10: the mode of the knob; a mode change runs the exit list of the old and the entry list of
         * the new mode. PW24, D3-PWR-070: a turn to Manual Defib or Pacer with the access `confirmed` or
         * `password` leaves the mode (also AED) for Monitor mode and asks first; a turn from Monitor mode
         * asks without re-entering it. `access.granted` enters the mode asked for (D3-PWR-072).
         */
        mode: {
          initial: "routing",
          on: {
            "knob.changed": [
              {
                guard: and(["turnAsksAccess", IN_MONITOR]),
                actions: ["openAccessDialog"],
              },
              {
                guard: "turnAsksAccess",
                target: ".monitor",
                actions: ["closeInput", "restartRows", "openAccessDialog"],
              },
              {
                guard: and([{ type: "changedTo", params: { position: "monitor" } }, IN_MONITOR]),
                actions: [{ type: "closeDialog", params: { mode: "monitor" } }],
              },
              {
                guard: { type: "changesTo", params: { position: "monitor" } },
                target: ".monitor",
                actions: ["closeInput", "restartRows"],
              },
              {
                guard: { type: "changesTo", params: { position: "manual" } },
                target: ".manual",
                actions: ["closeInput", "restartRows"],
              },
              {
                guard: { type: "changesTo", params: { position: "pacer" } },
                target: ".pacer",
                actions: ["closeInput", "restartRows"],
              },
              {
                guard: { type: "changesTo", params: { position: "aed" } },
                target: ".aed",
                actions: ["closeInput", "restartRows"],
              },
            ],
            "access.granted": [
              {
                guard: { type: "accessGrantedFor", params: { position: "manual" } },
                target: ".manual",
                actions: ["closeInput", "restartRows"],
              },
              {
                guard: { type: "accessGrantedFor", params: { position: "pacer" } },
                target: ".pacer",
                actions: ["closeInput", "restartRows"],
              },
            ],
          },
          states: {
            /** PW03, PW10: the mode of the knob position at the moment the main screen appears (D3-PWR-015); the access may ask first (D3-PWR-070). */
            routing: {
              always: [
                { guard: "knobAsksAccess", target: "monitor", actions: ["openAccessDialog"] },
                { guard: { type: "knobAt", params: { position: "monitor" } }, target: "monitor" },
                { guard: { type: "knobAt", params: { position: "manual" } }, target: "manual" },
                { guard: { type: "knobAt", params: { position: "pacer" } }, target: "pacer" },
                { guard: { type: "knobAt", params: { position: "aed" } }, target: "aed" },
              ],
            },
            monitor: {
              entry: [{ type: "cursorHome", params: { mode: "monitor" } }, "mode.enter.monitor"],
              exit: ["mode.exit.monitor"],
              on: inputHandlers("monitor"),
            },
            manual: {
              entry: [
                { type: "cursorHome", params: { mode: "manual" } },
                "mode.enter.manual",
                "therapyEnterManual",
              ],
              exit: ["mode.exit.manual", "therapyLeaveManual"],
              on: { ...inputHandlers("manual"), ...manualHandlers() },
            },
            pacer: {
              /** The pacer exists before the cursor goes home: its fields are among the focus targets (D3-PAC-003). */
              entry: [
                "mode.enter.pacer",
                "pacerEnter",
                { type: "cursorHome", params: { mode: "pacer" } },
              ],
              /** PA19, D3-PAC-055: the exit stops pacing and sends `pacingChanged { on: false }` before any entry action of the next position. */
              exit: ["pacerLeave", "mode.exit.pacer"],
              on: { ...inputHandlers("pacer"), ...pacerHandlers() },
            },
            aed: {
              entry: [
                { type: "cursorHome", params: { mode: "aed" } },
                "mode.enter.aed",
                "therapyEnterAed",
              ],
              exit: ["mode.exit.aed", "therapyLeaveAed"],
              on: { ...inputHandlers("aed"), ...aedHandlers() },
            },
          },
        },
        /**
         * The monitoring channels (04): they start when the main screen appears and stop when it goes.
         * The region follows `mode` in document order, so the ECG1 rules of the mode entry (D3-ECG-009)
         * have run when the channels first look.
         */
        monitoring: {
          initial: "running",
          states: { running: { entry: "startMonitoring", exit: "stopMonitoring" } },
        },
        /**
         * The NIBP measurement (04): it runs while the main screen shows; leaving `on` (the switch-off
         * countdown, a loss of power) stops a measurement without result (D3-PWR-021, OQ-2438).
         */
        nibp: {
          initial: "running",
          states: { running: { exit: "stopNibp" } },
        },
        /** D3-EVT-004 to D3-EVT-011, KN04, KN11: a marked event shows for 5 s; a new mark replaces it and restarts the 5 s. */
        mark: MARK_REGION,
        /** D3-MSG-013, NI01 to NI09: the notice, 3.0 s from the last trigger; it ends with `on` (switch-off delay, loss of power). */
        notice: NOTICE_REGION,
        /** PW19 to PW21: the depleted condition and its 180 s, evaluated from the moment the main screen appears (D3-PWR-050). */
        battery: BATTERY_REGION,
      },
    },
    /** PW08 to PW13: the switch-off delay and the closing phase (D3-PWR-020 to D3-PWR-024). */
    shuttingDown: {
      initial: "countdown",
      states: {
        countdown: {
          always: { guard: "powerLost", target: "#monitorD3.noPower", actions: [...LOSS_OF_POWER] },
          after: {
            "timer.countdown": [
              /** PW09: the count falls by one each second. */
              {
                guard: "countAboveOne",
                target: "countdown",
                reenter: true,
                actions: "decrementCountdown",
              },
              /** PW11: the count is 1: the closing phase begins and the mission ends. */
              {
                target: "closing",
                actions: ["stopAllSounds", "sendPowerOff"],
              },
            ],
          },
          on: {
            /** PW10: a turn to a mode cancels the switch-off; the mission goes on and the mode is entered as at a mode change (D3-PWR-022, D3-SCR-118). */
            "knob.changed": {
              guard: "changedToMode",
              target: ON_RUNNING,
              actions: [
                "restartRows",
                { type: "applyAlarmTrigger", params: { trigger: "lampTest.end" } },
              ],
            },
          },
        },
        closing: {
          always: {
            guard: "powerLost",
            target: "#monitorD3.noPower",
            actions: [...LOSS_IN_CLOSING],
          },
          after: {
            "timer.closing": [
              /** PW12: dark and `off`. */
              { guard: "knobAtOff", target: "#monitorD3.off" },
              /** PW13: with the knob at a mode the device switches on again as PW01. */
              { target: "#monitorD3.starting", actions: [...SWITCH_ON] },
            ],
          },
        },
      },
    },
  },
});
