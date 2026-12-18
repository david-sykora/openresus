import { not } from "xstate";

import { CODE_RETRY_MS, ON_HOLD_MS, POWER_OFF_PROMPT_MS } from "../constants.js";
import { machineSetup } from "../machine-setup.js";
import { startTimer, stopTimer } from "../timers.js";

/** PW13: the press of On/Off also starts the 8 s hard-off hold (C3-PWR-030). */
const armOnHold = startTimer("onHold", ON_HOLD_MS);

const raiseAddPowerOff = machineSetup.raise({ type: "msg.add", key: "powerOff" });
const raiseAddPacerPowerOff = machineSetup.raise({
  type: "msg.add",
  key: "switchOffPacerPowerOff",
});
const raiseRemovePowerOff = machineSetup.raise({ type: "msg.remove", key: "powerOff" });
const raiseRemovePacerPowerOff = machineSetup.raise({
  type: "msg.remove",
  key: "switchOffPacerPowerOff",
});
const raiseAddEnterCode = machineSetup.raise({ type: "msg.add", key: "enterCode" });
const raiseRemoveEnterCode = machineSetup.raise({ type: "msg.remove", key: "enterCode" });
const raiseAddCodeInvalid = machineSetup.raise({ type: "msg.add", key: "codeInvalid" });
const raiseRemoveCodeInvalid = machineSetup.raise({ type: "msg.remove", key: "codeInvalid" });
const raiseRemovePowerDown = machineSetup.raise({ type: "msg.remove", key: "systemPowerDown" });
const raiseCodeAccepted = machineSetup.raise({ type: "code.accepted" });
const raiseCodeCancelled = machineSetup.raise({ type: "code.cancelled" });

/** PW44, PW35, PW36: a digit softkey fills the next place; the fourth digit decides. */
const enterDigit = [
  {
    guard: "codeCorrect",
    target: "#promptNone",
    actions: ["unlockMission", raiseCodeAccepted],
  },
  { guard: "codeWrong", target: "retry" },
  { actions: "appendCodeDigit" },
] as const;

/** PW20, PW40: the prompt closes and the input is handled again in `on` (Input routing). */
const closeAndHandleAgain = { target: "#promptNone", actions: "raiseAgain" } as const;
/** PW19, PW17, PW38: the prompt closes and nothing else happens. */
const close = { target: "#promptNone" } as const;
/** PW24: no usable battery energy left on battery operation; the count starts (OQ-579). */
const toPowerDown = { guard: "powerExhausted", target: "powerDown" } as const;
/** PW18, PW26, PW28: the shutdown image; `powerChanged { on: false }` follows the stop actions of the regions. */
const shutDown = { target: "#monitorC3.shuttingDown", actions: "sendPowerOff" } as const;

/**
 * The part `prompt` of the power region inside `on` (PW13 to PW46): the power-off prompts, the
 * access-code prompt and the power-down count. While one is open it takes its keys first; the other
 * regions guard on `inputFree` (Input routing, X24).
 */
export const promptRegion = machineSetup.createStateConfig({
  id: "prompt",
  initial: "none",
  states: {
    none: {
      id: "promptNone",
      on: {
        /** PW15, PW16: On/Off opens the prompt at the press (C3-PWR-022, C3-PWR-028, OQ-577). */
        "press.on": [
          { guard: "pacerActive", target: "offPrompt.pacer", actions: armOnHold },
          { target: "offPrompt.normal", actions: armOnHold },
        ],
        /** PW34: manual mode is requested while the access code is required (C3-PWR-085). */
        "code.request": { guard: "manualCodeRequired", target: "codePrompt.entry" },
        "power.evaluate": toPowerDown,
      },
    },
    offPrompt: {
      on: {
        /** PW17: `Cancel` and the 10 s timeout; PW19: Back and Home close it as Cancel. */
        "press.soft7": close,
        "timer.powerOffPrompt": close,
        "press.back": close,
        "press.home": close,
        /** PW18: `OK` switches off through the shutdown image (C3-PWR-026). */
        "press.soft4": shutDown,
        /** PW21: a second On/Off press only starts the hold timer. */
        "press.on": { actions: armOnHold },
        /** PW20: any other key or the jog dial removes it as Cancel and acts normally. */
        "press.aed": closeAndHandleAgain,
        "press.analyse": closeAndHandleAgain,
        "press.manual": closeAndHandleAgain,
        "press.charge": closeAndHandleAgain,
        "press.shock": closeAndHandleAgain,
        "press.monitor": closeAndHandleAgain,
        "press.pacer": closeAndHandleAgain,
        "press.browser": closeAndHandleAgain,
        "press.alarm": closeAndHandleAgain,
        "press.event": closeAndHandleAgain,
        "dial.rotate": closeAndHandleAgain,
        "dial.press": closeAndHandleAgain,
        "power.evaluate": toPowerDown,
      },
      initial: "normal",
      states: {
        /** C3-PWR-022 to C3-PWR-025: `Power off?`, softkeys `OK` and `Cancel`, 10 s. */
        normal: {
          entry: [raiseAddPowerOff, startTimer("powerOffPrompt", POWER_OFF_PROMPT_MS)],
          exit: [raiseRemovePowerOff, stopTimer("powerOffPrompt")],
        },
        /** C3-PWR-028: `Switch off pacer? - Power off?` while the pacer is active. */
        pacer: {
          entry: [raiseAddPacerPowerOff, startTimer("powerOffPrompt", POWER_OFF_PROMPT_MS)],
          exit: [raiseRemovePacerPowerOff, stopTimer("powerOffPrompt")],
        },
      },
    },
    codePrompt: {
      on: {
        /** PW38: Back and Home close it; the previous mode stays. */
        "press.back": { target: "#promptNone", actions: raiseCodeCancelled },
        "press.home": { target: "#promptNone", actions: raiseCodeCancelled },
        /** PW39: On/Off closes the entry and opens `Power off?` (C3-PWR-088). */
        "press.on": [
          { guard: "pacerActive", target: "offPrompt.pacer", actions: armOnHold },
          { target: "offPrompt.normal", actions: armOnHold },
        ],
        /** PW40: any other key closes it and acts normally; Manual, Charge and the jog dial have no effect. */
        "press.aed": closeAndHandleAgain,
        "press.analyse": closeAndHandleAgain,
        "press.shock": closeAndHandleAgain,
        "press.monitor": closeAndHandleAgain,
        "press.pacer": closeAndHandleAgain,
        "press.browser": closeAndHandleAgain,
        "press.alarm": closeAndHandleAgain,
        "press.event": closeAndHandleAgain,
        "power.evaluate": toPowerDown,
      },
      initial: "entry",
      states: {
        /** C3-PWR-082, C3-PWR-084: `Enter code: _ _ _ _` with the digit softkeys. */
        entry: {
          entry: ["clearCode", raiseAddEnterCode],
          exit: raiseRemoveEnterCode,
          on: {
            /** PW44, PW35, PW36: a digit; the fourth one decides. */
            "press.soft1": enterDigit,
            "press.soft2": enterDigit,
            "press.soft3": enterDigit,
            "press.soft4": enterDigit,
            "press.soft5": enterDigit,
            /** PW45: `➔` and `⬅`. */
            "press.soft6": { actions: "toggleCodePage" },
            /** PW38: `Cancel`. */
            "press.soft7": { target: "#promptNone", actions: raiseCodeCancelled },
          },
        },
        /** C3-PWR-087: `Code invalid - Retry?`, `Yes` and `No`, 10 s. */
        retry: {
          entry: [raiseAddCodeInvalid, startTimer("codeRetry", CODE_RETRY_MS)],
          exit: [raiseRemoveCodeInvalid, stopTimer("codeRetry")],
          on: {
            "press.soft3": { target: "entry" },
            "press.soft5": { target: "#promptNone", actions: raiseCodeCancelled },
            "timer.codeRetry": { target: "#promptNone", actions: raiseCodeCancelled },
          },
        },
      },
    },
    /** C3-PWR-048: `System Power-down in <n> sec` from 10 to 1, then the shutdown image. */
    powerDown: {
      id: "promptPowerDown",
      entry: "startPowerDownCount",
      exit: [raiseRemovePowerDown, stopTimer("powerDown")],
      on: {
        /** PW13: On/Off only starts the hold timer during the count. */
        "press.on": { actions: armOnHold },
        /** PW25, PW26 */
        "timer.powerDown": [
          { guard: "powerDownAboveOne", actions: "stepPowerDownCount" },
          shutDown,
        ],
        /** PW27: mains is on or a present battery is above 0 %. */
        "power.evaluate": { guard: not("powerExhausted"), target: "none" },
      },
    },
  },
});
