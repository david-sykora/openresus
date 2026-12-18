import { machineSetup } from "../machine-setup.js";

/** The transitions to a status of the module, taken when the module reports that status. */
const toStatus = {
  idle: { guard: { type: "spo2StatusIs", params: { status: "idle" } }, target: "idle" },
  noSensor: {
    guard: { type: "spo2StatusIs", params: { status: "noSensor" } },
    target: "noSensor",
  },
  searching: {
    guard: { type: "spo2StatusIs", params: { status: "searching" } },
    target: "searching",
  },
  lowPerfusion: {
    guard: { type: "spo2StatusIs", params: { status: "lowPerfusion" } },
    target: "lowPerfusion",
  },
  measuring: {
    guard: { type: "spo2StatusIs", params: { status: "measuring" } },
    target: "measuring",
  },
} as const;

/**
 * The `spo2` region (SP01 to SP16): the module (status), the parameter the
 * area shows (view) and the COHb and MetHb advisory.
 */
export const spo2Region = machineSetup.createStateConfig({
  type: "parallel",
  on: {
    "ui.spo2Setting": { actions: "setSpo2Setting" },
  },
  states: {
    status: {
      initial: "warmup",
      states: {
        /** SP01: no values and no messages during the first 20 s. */
        warmup: { after: { spo2Warmup: "idle" } },
        /** No patient is known yet: no message. */
        idle: {
          always: [
            toStatus.noSensor,
            toStatus.searching,
            toStatus.lowPerfusion,
            toStatus.measuring,
          ],
        },
        /** SP04, SP05: no sensor; the area goes inactive after 10 s. */
        noSensor: {
          entry: ["markPulseLost", machineSetup.raise({ type: "msg.add", key: "spo2NoSensor" })],
          exit: [
            "clearSpo2Inactive",
            machineSetup.raise({ type: "msg.remove", key: "spo2NoSensor" }),
          ],
          after: { spo2Inactive: { actions: "markSpo2Inactive" } },
          always: [toStatus.idle, toStatus.searching, toStatus.lowPerfusion, toStatus.measuring],
        },
        /** SP06, SP07: the sensor is on and there is no pulse. */
        searching: {
          entry: ["markPulseLost", machineSetup.raise({ type: "msg.add", key: "spo2Searching" })],
          exit: machineSetup.raise({ type: "msg.remove", key: "spo2Searching" }),
          always: [toStatus.idle, toStatus.noSensor, toStatus.lowPerfusion, toStatus.measuring],
        },
        /** SP08, SP09: a pulse with a weak perfusion. */
        lowPerfusion: {
          entry: [
            "clearPulseLost",
            machineSetup.raise({ type: "msg.add", key: "spo2LowPerfusion" }),
          ],
          exit: machineSetup.raise({ type: "msg.remove", key: "spo2LowPerfusion" }),
          on: { "pulse.beat": { actions: "playSpo2Pulse" } },
          always: [toStatus.idle, toStatus.noSensor, toStatus.searching, toStatus.measuring],
        },
        /** SP10, SP15: SpO2 and PR are measured; each pulse beat sounds the pulse tone. */
        measuring: {
          entry: "clearPulseLost",
          on: { "pulse.beat": { actions: "playSpo2Pulse" } },
          always: [toStatus.idle, toStatus.noSensor, toStatus.searching, toStatus.lowPerfusion],
        },
      },
    },
    view: {
      initial: "spo2",
      on: {
        /** SP10, SP11: the parameter row of the area menu. */
        "spo2.parameter": [
          {
            guard: { type: "spo2ParameterIs", params: { parameter: "cohb" } },
            target: ".cohb",
            reenter: true,
          },
          {
            guard: { type: "spo2ParameterIs", params: { parameter: "methb" } },
            target: ".methb",
            reenter: true,
          },
          { target: ".spo2" },
        ],
      },
      states: {
        spo2: { entry: "showSpo2Parameter" },
        /** L15-SPO-006: COHb shows for 10 s, then SpO2 again. */
        cohb: {
          entry: "showCohbParameter",
          after: { spo2View: "spo2" },
        },
        methb: {
          entry: "showMethbParameter",
          after: { spo2View: "spo2" },
        },
      },
    },
    advisory: {
      initial: "none",
      states: {
        none: {
          always: [
            { guard: { type: "advisoryIs", params: { kind: "cohb" } }, target: "cohb" },
            { guard: { type: "advisoryIs", params: { kind: "methb" } }, target: "methb" },
          ],
        },
        /** SP12, SP13: COHb above 10 %. ALARMS silences it (SP13). */
        cohb: {
          entry: machineSetup.raise({ type: "msg.add", key: "advisoryCohb" }),
          exit: [
            "resetAdvisorySilenced",
            machineSetup.raise({ type: "msg.remove", key: "advisoryCohb" }),
          ],
          on: { "press.alarms": { actions: "silenceAdvisory" } },
          always: [
            { guard: { type: "advisoryIs", params: { kind: "none" } }, target: "none" },
            { guard: { type: "advisoryIs", params: { kind: "methb" } }, target: "methb" },
          ],
        },
        /** SP14: MetHb above 3 %. */
        methb: {
          entry: machineSetup.raise({ type: "msg.add", key: "advisoryMethb" }),
          exit: [
            "resetAdvisorySilenced",
            machineSetup.raise({ type: "msg.remove", key: "advisoryMethb" }),
          ],
          on: { "press.alarms": { actions: "silenceAdvisory" } },
          always: [
            { guard: { type: "advisoryIs", params: { kind: "none" } }, target: "none" },
            { guard: { type: "advisoryIs", params: { kind: "cohb" } }, target: "cohb" },
          ],
        },
      },
    },
  },
});
