import { machineSetup } from "./machine-setup.js";

/** PW21, D3-PWR-047: the automatic switch-off of the depleted condition is a loss of power with `depletedOff` set; the alarms end as at PW14 (D3-ALM-211). */
const DEPLETED_OFF = [
  "stopAllSounds",
  "alarmsPowerOff",
  "recordLoss",
  "markDepletedOff",
  "sendPowerOff",
] as const;

/** D3-EVT-004 to D3-EVT-011, KN04, KN11: a marked event shows for 5 s; a new mark replaces it and restarts the 5 s. */
export const MARK_REGION = machineSetup.createStateConfig({
  initial: "none",
  states: {
    none: {
      on: { "event.mark": { target: "shown", actions: ["recordMark", "sendEventMarked"] } },
    },
    shown: {
      on: {
        "event.mark": {
          target: "shown",
          reenter: true,
          actions: ["recordMark", "sendEventMarked"],
        },
      },
      after: { "timer.eventMark": "none" },
    },
  },
});

/** D3-MSG-013, NI01 to NI09: the notice, 3.0 s from the last trigger; it ends with `on` (switch-off delay, loss of power). */
export const NOTICE_REGION = machineSetup.createStateConfig({
  initial: "none",
  states: {
    none: { on: { "notice.show": "shown" } },
    shown: {
      on: { "notice.show": { target: "shown", reenter: true } },
      after: { "timer.notice": "none" },
    },
  },
});

/** PW19 to PW21: the depleted condition and its 180 s, evaluated from the moment the main screen appears (D3-PWR-050). */
export const BATTERY_REGION = machineSetup.createStateConfig({
  initial: "normal",
  states: {
    normal: { always: { guard: "depletedHolds", target: "depleted" } },
    depleted: {
      always: { guard: "depletedEnded", target: "normal" },
      after: {
        "timer.depleted": { target: "#monitorD3.noPower", actions: [...DEPLETED_OFF] },
      },
    },
  },
});
