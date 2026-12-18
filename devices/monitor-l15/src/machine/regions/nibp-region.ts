import { machineSetup } from "../machine-setup.js";

/** NB02 to NB06, L15-NBP-001, L15-NBP-002: the key and the menu row `Start` start a measurement or say why not. */
const START_FROM_IDLE = [
  { guard: "nibpCuffOn", target: "measuring", actions: "startNibpManual" },
  { actions: "showNibpCheckCuff" },
] as const;

/** NB05, NB06: the interval is due. */
const AUTO_FROM_IDLE = [
  { guard: "nibpCuffOn", target: "measuring", actions: "startNibpAuto" },
  { actions: ["showNibpCheckCuff", machineSetup.raise({ type: "nibp.restart" })] },
] as const;

/**
 * The `nibp` region (NB01 to NB16): the module (self-test, idle, measuring) and the interval
 * countdown. A measurement ends at its seeded duration with the result, a failure or dashes, or
 * earlier by NIBP, "fail now" or the cuff coming off.
 */
export const nibpRegion = machineSetup.createStateConfig({
  type: "parallel",
  entry: "resetNibp",
  exit: "resetNibp",
  on: {
    /** NB13 */
    "ui.nibpInitialPressure": { actions: "setNibpInitialPressure" },
  },
  states: {
    module: {
      initial: "initializing",
      states: {
        /** NB01, NB02: the self-test takes 3 s; NIBP says `NIBP Initializing`. */
        initializing: {
          after: {
            nibpInit: {
              target: "idle",
              actions: machineSetup.raise({ type: "nibp.ready" }),
            },
          },
          on: {
            "press.nibp": { actions: "showNibpInitializing" },
            "nibp.start": { actions: "showNibpInitializing" },
          },
        },
        idle: {
          on: {
            "press.nibp": START_FROM_IDLE,
            "nibp.start": START_FROM_IDLE,
            "nibp.auto": AUTO_FROM_IDLE,
          },
        },
        /** NB07, NB08, NB09, NB14, NB16: the LED is lit while this state is active (L15-CTL-086). */
        measuring: {
          after: {
            nibpMeasure: [
              { guard: "nibpFailureArmed", target: "idle", actions: "failNibp" },
              { guard: "nibpReadingNull", target: "idle", actions: "finishNibpWithoutValue" },
              { target: "idle", actions: "finishNibpResult" },
            ],
          },
          on: {
            "press.nibp": { target: "idle", actions: "cancelNibp" },
            "server.nibpFailNow": { target: "idle", actions: "failNibp" },
            "patient.cuffOff": { target: "idle", actions: "endNibpCuffOff" },
          },
        },
      },
    },
    interval: {
      initial: "off",
      states: {
        /** NB01, NB10: the countdown starts when the module is ready or the interval is set. */
        off: {
          on: {
            "nibp.ready": {
              guard: "nibpIntervalConfigured",
              target: "counting",
              actions: "restartNibpInterval",
            },
            "ui.nibpInterval": [
              {
                guard: "nibpIntervalSet",
                target: "counting",
                actions: ["storeNibpInterval", "restartNibpInterval"],
              },
              { actions: "storeNibpInterval" },
            ],
          },
        },
        /** NB05, NB06, NB11, NB12: the countdown runs; at 0 the interval is due. */
        counting: {
          after: {
            nibpDue: {
              target: "suspended",
              actions: machineSetup.raise({ type: "nibp.auto" }),
            },
          },
          on: {
            "nibp.restart": { target: "counting", reenter: true, actions: "restartNibpInterval" },
            "ui.nibpInterval": [
              {
                guard: "nibpIntervalSet",
                target: "counting",
                reenter: true,
                actions: ["storeNibpInterval", "restartNibpInterval"],
              },
              { target: "off", actions: "storeNibpInterval" },
            ],
          },
        },
        /** The interval is due and its automatic measurement runs or was refused; it starts again at the end. */
        suspended: {
          on: {
            "nibp.restart": { target: "counting", actions: "restartNibpInterval" },
            "ui.nibpInterval": [
              { guard: "nibpIntervalSet", actions: "storeNibpInterval" },
              { target: "off", actions: "storeNibpInterval" },
            ],
          },
        },
      },
    },
  },
});
