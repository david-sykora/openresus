import { machineSetup } from "../machine-setup.js";

/** A transition taken when a CO2 line is attached. */
const lineAttached = {
  guard: { type: "co2LineIs", params: { line: "attached" } },
  target: "initializing",
} as const;

/** A transition taken when no CO2 line is attached. */
const lineOff = {
  guard: { type: "co2LineIs", params: { line: "off" } },
  target: "lineOff",
} as const;

/**
 * The `co2` region (CO01 to CO10): the sampling line and the module that
 * follows it. A line attached at power on starts its 18 s initialisation when
 * the home screen appears (OQ-224).
 */
export const co2Region = machineSetup.createStateConfig({
  initial: "noLine",
  on: {
    "ui.co2Scale": { actions: "setCo2Scale" },
  },
  states: {
    /** No line has been attached since power on: no message. */
    noLine: { always: lineAttached },
    /** CO01: `CO2 Initializing` for 18 s. */
    initializing: {
      entry: ["startCo2Init", machineSetup.raise({ type: "msg.add", key: "co2Initializing" })],
      exit: machineSetup.raise({ type: "msg.remove", key: "co2Initializing" }),
      after: { co2Init: "ready" },
      always: lineOff,
    },
    /** CO05: the line was removed. */
    lineOff: {
      entry: machineSetup.raise({ type: "msg.add", key: "co2LineOff" }),
      exit: machineSetup.raise({ type: "msg.remove", key: "co2LineOff" }),
      always: lineAttached,
    },
    ready: {
      initial: "zeroLine",
      entry: "startApneaWatch",
      exit: "stopApneaWatch",
      always: lineOff,
      on: {
        /** CO02, CO04: a breath is recorded and the 30 s start again. */
        "co2.breath": {
          actions: [
            "recordBreath",
            "startApneaWatch",
            machineSetup.raise({ type: "msg.remove", key: "alarmNoBreath" }),
          ],
        },
        /** CO04: 30 s without a breath. */
        "timer.apnea": { actions: "showApnea" },
        "timer.apneaTick": { actions: "tickApnea" },
      },
      states: {
        /** CO01: the flat zero line until the first breath. */
        zeroLine: {
          on: {
            "co2.breath": {
              target: "monitoring",
              actions: [
                "recordBreath",
                "startApneaWatch",
                machineSetup.raise({ type: "msg.remove", key: "alarmNoBreath" }),
              ],
            },
          },
        },
        monitoring: {
          /** CO07: periodic autozero; off unless the setup enables it. */
          after: { co2AutozeroPeriod: { guard: "autozeroEnabled", target: "autozero" } },
        },
        autozero: {
          entry: machineSetup.raise({ type: "msg.add", key: "co2Autozero" }),
          exit: machineSetup.raise({ type: "msg.remove", key: "co2Autozero" }),
          after: { co2Autozero: "monitoring" },
        },
      },
    },
  },
});
