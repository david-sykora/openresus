import {
  BLANK_MS,
  CURVE_AREA_MS,
  CURVE_LABELS_MS,
  DARK_MS,
  JOG_LIGHT_OFF_MS,
  JOG_LIGHT_ON_MS,
  JOG_LIGHT_SCREEN_MS,
  OPERATING_LED_OFF_MS,
  OPERATING_LED_ON_MS,
  OPERATING_LED_STEADY_MS,
  PARAMETER_AREA_MS,
  SOFTKEY_LABELS_MS,
  SOFTKEY_LINE_MS,
  SPLASH_MS,
  STATUS_LINE_MS,
} from "../power/boot-timeline.js";
import { ON_HOLD_MS, SHUTDOWN_MS } from "./constants.js";
import { createInitialContext } from "./context.js";
import { machineSetup } from "./machine-setup.js";
import { displayRegion } from "./regions/display-region.js";
import { ecg12Region, ecg12SendRegion } from "./regions/ecg12-region.js";
import { messagesRegion } from "./regions/messages-region.js";
import { metronomeRegion } from "./regions/metronome-region.js";
import { modeRegion } from "./regions/mode-region.js";
import { co2Region, ecgRegion, spo2Region } from "./regions/monitoring-regions.js";
import { nibpRegion } from "./regions/nibp-region.js";
import { pacerRegion } from "./regions/pacer-region.js";
import { alarmsRegion } from "./regions/placeholder-regions.js";
import { promptRegion } from "./regions/prompt-region.js";
import { soundRegion } from "./regions/sound-region.js";
import { syncRegion } from "./regions/sync-region.js";
import { therapyRegion } from "./regions/therapy-region.js";
import { uiRegion } from "./regions/ui-region.js";
import { startTimer, stopTimer } from "./timers.js";

/** PW13: a new press of On/Off starts the 8 s hold; the press that switched the device on does not (C3-PWR-013). */
const armOnHold = startTimer("onHold", ON_HOLD_MS);
const cancelOnHold = stopTimer("onHold");

/**
 * PW10, PW11, PW24, PW41: the home screen is complete. The self-test fault shows `Selftest failed`
 * until switch-off (C3-PWR-016) except after an instant start, where the self-test is skipped
 * (C3-PWR-095), a Manual start with the code required opens the code prompt over
 * the monitoring screen (C3-PWR-021), and the supply is looked at again (OQ-579).
 */
const announceStart = machineSetup.enqueueActions(({ check, enqueue }) => {
  if (check("selfTestFails") && !check("instantMission")) {
    enqueue.raise({ type: "msg.add", key: "selftestFailed" });
  }
  if (check("startsInManual") && check("manualCodeRequired")) {
    enqueue.raise({ type: "code.request" });
  }
  enqueue.raise({ type: "power.evaluate" });
  enqueue.raise({ type: "power.supply" });
});

/** The screens of the start-up that follow one another (C3-PWR-010). */
const drawing = machineSetup.createStateConfig({
  initial: "softkeyLine",
  states: {
    softkeyLine: { after: { [SOFTKEY_LINE_MS]: "softkeyLabels" } },
    softkeyLabels: { after: { [SOFTKEY_LABELS_MS]: "curveArea" } },
    curveArea: { after: { [CURVE_AREA_MS]: "curveLabels" } },
    curveLabels: { after: { [CURVE_LABELS_MS]: "parameterArea" } },
    parameterArea: { after: { [PARAMETER_AREA_MS]: "statusLine" } },
    statusLine: { after: { [STATUS_LINE_MS]: "#monitorC3.on" } },
  },
});

/**
 * The MonitorC3 machine (13-statechart): power and the start-up sequence, the batteries and mains,
 * the prompts, the mode keys, the menu engine, the messages, the palette and the sound. The region
 * `alarms` is a placeholder with the single state `off` (the alarm system is not simulated).
 *
 * Create it with `createActor(monitorC3Machine, { input, clock })`, where `input` is a
 * `MachineInput` and `clock` the same injected clock.
 */
export const monitorC3Machine = machineSetup.createMachine({
  id: "monitorC3",
  context: ({ input }) => createInitialContext(input),
  initial: "off",
  on: {
    /** PW30: a battery slot changed, in every state, also while off (C3-PWR-064). */
    "server.setBattery": { actions: ["applyBattery", "raisePowerEvaluate"] },
    /** PW29: mains changed; the LED follows at once, the power block after 4.5 s or 4.3 s. */
    "server.setMains": { actions: ["applyMains", "startMainsDisplay", "raisePowerEvaluate"] },
    /** PW32, PW33: the profile waits for the next switch-on; the simulation fields apply at once. */
    "setup.changed": { actions: "storePendingSetup" },
    /** NB28: the armed NIBP failure is kept in every state, also while the device is off (the join replay). */
    "server.nibpFailNext": { actions: "storeNibpFailure" },
    /** AE53: the forced result of the next analysis is kept in every state, also while the device is off. */
    "server.forceDecision": { actions: "storeDecisionOverride" },
    /** The therapy cable is kept in every state, also while the device is off (the join replay). */
    "patient.cableOn": { actions: "storeTherapyCable" },
    "patient.cableOff": { actions: "storeTherapyCable" },
    /** The snapshot is kept also while the device is off; a switched-on device stores it in the region `ecg`. */
    "patient.updated": { actions: "storePatient" },
    /** PW43: the power block switches. */
    "timer.mainsDisplay": { actions: "switchPowerBlock" },
  },
  states: {
    /** C3-PWR-003: only On/Off, AED and Manual act; everything else has no effect. */
    off: {
      on: {
        /** PW01, PW48 */
        "press.on": [
          {
            guard: "instantStart",
            target: "on",
            actions: ["beginMissionMonitoring", "sendPowerOn"],
          },
          { target: "booting", actions: ["beginMissionMonitoring", "sendPowerOn"] },
        ],
        /** PW02, PW49 */
        "press.aed": [
          { guard: "instantStart", target: "on", actions: ["beginMissionAed", "sendPowerOn"] },
          { target: "booting", actions: ["beginMissionAed", "sendPowerOn"] },
        ],
        /** PW03, PW50 */
        "press.manual": [
          { guard: "instantStart", target: "on", actions: ["beginMissionManual", "sendPowerOn"] },
          { target: "booting", actions: ["beginMissionManual", "sendPowerOn"] },
        ],
      },
    },
    /** C3-PWR-010: the start-up sequence; only the 8 s hold of On/Off acts (C3-PWR-012, C3-PWR-013). */
    booting: {
      initial: "dark",
      on: {
        /** PW13, PW42 */
        "press.on": { actions: armOnHold },
        "release.on": { actions: cancelOnHold },
        /** PW14: the hard off, the screen goes dark at once. */
        "timer.onHold": { target: "off", actions: "sendPowerOff" },
        /** PW28: no supply at all. */
        "power.supply": {
          guard: "noSupply",
          target: "off",
          actions: ["sendPowerOff", cancelOnHold],
        },
      },
      /** PW04, PW05, PW47: the LED pattern and the jog-dial light run on their own times (C3-PWR-010, OQ-566). */
      after: {
        [OPERATING_LED_ON_MS]: { actions: "operatingLedLit" },
        [OPERATING_LED_OFF_MS]: { actions: "operatingLedDark" },
        [OPERATING_LED_STEADY_MS]: { actions: "operatingLedLit" },
        [JOG_LIGHT_ON_MS]: { actions: "jogLightOn" },
        [JOG_LIGHT_OFF_MS]: { actions: "jogLightOff" },
      },
      states: {
        dark: { after: { [DARK_MS]: "jogLight" } },
        jogLight: { after: { [JOG_LIGHT_SCREEN_MS]: "splash" } },
        /** PW07, PW08: the blank screen only after the On/Off key (OQ-541). */
        splash: {
          after: {
            [SPLASH_MS]: [{ guard: "startsInMonitoring", target: "blank" }, { target: "drawing" }],
          },
        },
        blank: { after: { [BLANK_MS]: "drawing" } },
        drawing,
      },
    },
    /** The device is on: every region runs (PW10, PW11). */
    on: {
      type: "parallel",
      entry: ["startMissionTimers", "startMonitoring", announceStart],
      exit: "endMission",
      on: {
        "release.on": { actions: cancelOnHold },
        /** PW14: the hard off from every powered state. */
        "timer.onHold": { target: "off", actions: "sendPowerOff" },
        /** PW31 */
        "timer.runTime": { actions: "recalculateRunTime" },
        /** PW28, PW30: no supply goes dark at once; otherwise the texts of the batteries follow. */
        "power.supply": [
          { guard: "noSupply", target: "off", actions: "sendPowerOff" },
          { actions: "syncBatteryTexts" },
        ],
      },
      states: {
        prompt: promptRegion,
        mode: modeRegion,
        therapy: therapyRegion,
        sync: syncRegion,
        metronome: metronomeRegion,
        pacer: pacerRegion,
        ecg: ecgRegion,
        spo2: spo2Region,
        co2: co2Region,
        nibp: nibpRegion,
        ecg12: ecg12Region,
        ecg12Send: ecg12SendRegion,
        messages: messagesRegion,
        ui: uiRegion,
        display: displayRegion,
        sound: soundRegion,
        alarms: alarmsRegion,
      },
    },
    /** C3-PWR-026: the shutdown image for 6 s; every key and the jog dial have no effect. */
    shuttingDown: {
      after: { [SHUTDOWN_MS]: "off" },
      on: {
        /** PW28 */
        "power.supply": { guard: "noSupply", target: "off" },
      },
    },
  },
});
