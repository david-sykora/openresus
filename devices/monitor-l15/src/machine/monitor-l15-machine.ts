import { PRINT_START_TIMER_ID } from "./actions/twelve-lead-actions.js";
import { DEFAULT_MESSAGE_MS, ON_HOLD_MS } from "./constants.js";
import { createInitialContext } from "./context.js";
import { machineSetup } from "./machine-setup.js";
import { initialMetronome } from "./metronome-context.js";
import { ratioTextOf } from "./metronome-schedule.js";
import { acquisitionRegion } from "./regions/acquisition-region.js";
import { co2Region } from "./regions/co2-region.js";
import { displayRegion } from "./regions/display-region.js";
import { ecgRegion } from "./regions/ecg-region.js";
import { messagesRegion } from "./regions/messages-region.js";
import { metronomeRegion } from "./regions/metronome-region.js";
import { nibpRegion } from "./regions/nibp-region.js";
import { pacerRegion } from "./regions/pacer-region.js";
import {
  alarmsRegion,
  eventsRegion,
  ipRegion,
  printerRegion,
  tempRegion,
  trendsRegion,
  wirelessRegion,
} from "./regions/placeholder-regions.js";
import { powerRegion } from "./regions/power-region.js";
import { spo2Region } from "./regions/spo2-region.js";
import { therapyRegion } from "./regions/therapy-region.js";
import { transmissionRegion } from "./regions/transmission-region.js";
import { uiRegion } from "./regions/ui-region.js";
import { sessionTimeOf } from "./session-time.js";

/** Starts the 2 s hold of ON (TOP10); `release.on` cancels it. */
const armOnHold = machineSetup.raise({ type: "timer.onHold" }, { id: "onHold", delay: ON_HOLD_MS });

/** X01: ON does not turn the device off while pacing: alert tone and `Pacing in Progress` for 3 s. */
const refuseOff = [
  machineSetup.emit({ type: "playTone", id: "tone-alert" }),
  machineSetup.raise({
    type: "msg.add",
    key: "pacingInProgress",
    durationMs: DEFAULT_MESSAGE_MS,
  }),
];

/**
 * TOP11, TOP12: the metronome stops with the device (`raise:metronome.stop`, which no region
 * receives any more once the device is off). A running or silenced metronome reports
 * `cprMetronome` off and logs `Metronome off` as ME07 does; its message goes with all messages.
 */
const stopMetronomeAtPowerOff = machineSetup.enqueueActions(({ context, check, enqueue }) => {
  if (check("metronomeRunning") || check("metronomeSilenced")) {
    enqueue.emit({
      type: "sendAction",
      action: {
        type: "cprMetronome",
        on: false,
        ratio: ratioTextOf(context, context.metronome.setting),
        at: sessionTimeOf(context.clock),
      },
    });
    enqueue.emit({ type: "logEvent", text: "Metronome off", atMs: context.clock.now() });
  }
  enqueue.assign({ metronome: initialMetronome() });
});

/**
 * TOP09, TOP11, TOP12: what the device does when it goes off. Sync off is reported before
 * `powerChanged` (L15-SYN-011); a voice prompt that runs or is still due ends (L15-PWR-006).
 */
const powerOff = [
  machineSetup.cancel("onHold"),
  machineSetup.emit({ type: "stopVoice" }),
  "cancelMessageTimers",
  "cancelMonitoringTimers",
  "clearOnPowerOff",
  "reportSyncOffAtPowerOff",
  "clearTherapy",
  "clearPacer",
  "clearTwelveLeadAtPowerOff",
  "clearTransmissionAtPowerOff",
  machineSetup.cancel(PRINT_START_TIMER_ID),
  stopMetronomeAtPowerOff,
  "markOff",
  "sendPowerOff",
] as const;

/** TOP06, TOP07: the self-test passed or failed, the sequence is over. */
const bootDone = [
  machineSetup.emit({ type: "playTone", id: "tone-power-on" }),
  "raiseStartMode",
] as const;

/**
 * TOP17, TOP18: an instant start (L15-PWR-042) skips the lamp test, the white frame, the splash, the
 * headers frame and the self-test message: the device is on at once, the self-test counts as passed
 * (`selfTestResult` and the simulated fault have no effect), the power-on tone sounds and the start
 * mode follows (L15-PWR-010).
 */
const instantBoot = ["startInstant", "sendPowerOn", "finishBootPassed", ...bootDone] as const;

/**
 * The MonitorL15 machine (13-statechart): power and the boot sequence, the
 * battery, the speed dial navigation and the menus, and the messages. The
 * regions of the features that are not in 1.0 (docs/ideas.md) exist with a
 * single idle state; the ecg, spo2 and co2 regions are the monitoring.
 *
 * Create it with `createActor(monitorL15Machine, { input, clock })`, where
 * `input` is a `MachineInput` and `clock` the same session clock.
 */
export const monitorL15Machine = machineSetup.createMachine({
  id: "monitorL15",
  context: ({ input }) => createInitialContext(input),
  initial: "off",
  on: {
    /** TOP16, PW01: batteries and auxiliary power are updated in every top-level state. */
    "server.setBattery": { actions: ["applyBattery", "raisePowerEvaluate"] },
    "server.setAux": { actions: ["applyAux", "raisePowerEvaluate"] },
    /** The therapy cable and the override of the next decision are kept in every top-level state. */
    "server.cableOk": { actions: "storeCableOk" },
    "server.cableFault": { actions: "storeCableFault" },
    "server.forceDecision": { actions: "storeDecisionOverride" },
    /** NB15: the armed NIBP failure is kept in every top-level state, because the server keeps it per device. */
    "server.nibpFailNext": { actions: "storeNibpFailure" },
    /** TOP15, UI43, MS07, L15-SET-001. */
    "setup.changed": { actions: "storePendingSetup" },
    "patient.updated": { actions: "storePatient" },
    "settings.update": { actions: "storeSettings" },
    "therapy.shockCount": { actions: "storeShockCount" },
  },
  states: {
    off: {
      on: {
        "press.on": [
          /** TOP18: off for 30 s or more and the profile that is taken starts instantly. */
          {
            guard: "instantStartFresh",
            target: "on",
            actions: ["applyPendingSetup", "startFreshSession", ...instantBoot],
          },
          /** TOP17: off for less than 30 s and the profile in force starts instantly. */
          { guard: "instantStartResumed", target: "on", actions: instantBoot },
          /** TOP02: off for 30 s or more: settings from the profile, counter 0, new record. */
          {
            guard: "offFor30s",
            target: "booting",
            actions: ["applyPendingSetup", "startFreshSession", "startLampTest", "sendPowerOn"],
          },
          /**
           * TOP01: off for less than 30 s: the settings, counter and record
           * are kept, and a pending profile stays pending.
           */
          {
            target: "booting",
            actions: ["startLampTest", "sendPowerOn"],
          },
        ],
      },
    },
    booting: {
      initial: "whiteFrame",
      /** TOP05: the key LEDs go off after 1.1 s. */
      after: { lampTest: { actions: "endLampTest" } },
      on: {
        /** TOP08: every control except ON is ignored during the self-test, so none is listed. */
        "press.on": { actions: armOnHold },
        "release.on": { actions: machineSetup.cancel("onHold") },
        /** TOP09, L15-PWR-012. */
        "timer.onHold": { target: "off", actions: powerOff },
      },
      states: {
        whiteFrame: { after: { bootWhite: "splash" } },
        splash: { after: { bootSplash: "headers" } },
        headers: {
          after: {
            bootHeaders: [
              /** TOP06 */
              {
                guard: "selfTestPasses",
                target: "#monitorL15.on",
                actions: [
                  "finishBootPassed",
                  ...bootDone,
                  machineSetup.raise({
                    type: "msg.add",
                    key: "selfTestPassed",
                    durationMs: DEFAULT_MESSAGE_MS,
                  }),
                ],
              },
              /** TOP07: the message stays until the next power off (OQ-175). */
              {
                target: "#monitorL15.on",
                actions: [
                  "finishBootFailed",
                  ...bootDone,
                  machineSetup.raise({ type: "msg.add", key: "selfTestFailed" }),
                ],
              },
            ],
          },
        },
      },
    },
    on: {
      type: "parallel",
      on: {
        "press.on": [
          /** X01, L15-PWR-003: ON keeps the device on while pacing. */
          { guard: "pacerOn", actions: refuseOff },
          /** TOP10 */
          { actions: armOnHold },
        ],
        "release.on": { actions: machineSetup.cancel("onHold") },
        "timer.onHold": [
          { guard: "pacerOn", actions: refuseOff },
          /** TOP11 */
          { target: "off", actions: powerOff },
        ],
        /** TOP12: all battery capacity is used up and there is no auxiliary power. */
        "power.exhausted": { guard: "noAuxConnected", target: "off", actions: powerOff },
      },
      states: {
        power: powerRegion,
        therapy: therapyRegion,
        pacer: pacerRegion,
        metronome: metronomeRegion,
        ecg: ecgRegion,
        spo2: spo2Region,
        nibp: nibpRegion,
        co2: co2Region,
        ip: ipRegion,
        temp: tempRegion,
        trends: trendsRegion,
        messages: messagesRegion,
        ui: uiRegion,
        display: displayRegion,
        acquisition: acquisitionRegion,
        printer: printerRegion,
        events: eventsRegion,
        transmission: transmissionRegion,
        wireless: wirelessRegion,
        alarms: alarmsRegion,
      },
    },
  },
});
