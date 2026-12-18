import { machineSetup } from "../machine-setup.js";

/** A key, softkey or jog event of an input that is not held by a prompt (Input routing, order 10). */
const onInput = { guard: "inputFree", actions: "therapyStep" } as const;

/** The step of the region, for events that no prompt holds back. */
const step = { actions: "therapyStep" } as const;

/** The pads are plugged into the device or unplugged: the cable is stored, then the step looks at it (MA33 to MA35). */
const onCable = { actions: ["storeTherapyCable", "therapyStep"] } as const;

/**
 * The region `therapy` (AE05 to AE55, MA01 to MA41, CT01 to CT07): AED mode, manual mode, the CPR
 * timer, the mode clock and the shock counter. The state is the part `therapy` of the context and
 * its steps are pure functions (`therapy/`; the AED states are phases of `therapy.aed`, not
 * substates); this region maps the events to them, among them the QRS and the sync mode of the
 * sync hold.
 * Leaving the region with the mission writes `Defibrillator deactivated` before the stop actions.
 */
export const therapyRegion = machineSetup.createStateConfig({
  initial: "active",
  exit: "therapyLeave",
  states: {
    active: {
      on: {
        "mode.enterMonitoring": step,
        "mode.enterAed": step,
        "mode.enterManual": step,
        "mode.enterPacer": step,
        "press.on": onInput,
        "press.aed": onInput,
        "press.manual": onInput,
        "press.analyse": onInput,
        "press.charge": onInput,
        "press.shock": onInput,
        "press.monitor": onInput,
        "press.pacer": onInput,
        "press.browser": onInput,
        "press.back": onInput,
        "press.home": onInput,
        "press.alarm": onInput,
        "press.event": onInput,
        "press.soft1": onInput,
        "press.soft2": onInput,
        "press.soft3": onInput,
        "press.soft4": onInput,
        "press.soft5": onInput,
        "press.soft6": onInput,
        "press.soft7": onInput,
        "release.shock": step,
        "dial.rotate": onInput,
        "dial.press": onInput,
        "patient.padsOn": step,
        "patient.padsOff": step,
        "patient.cableOn": onCable,
        "patient.cableOff": onCable,
        "patient.qrs": step,
        "sync.changed": step,
        "timer.manualEntry": step,
        "timer.charge": step,
        "timer.readyTimeout": step,
        "timer.shockHold": step,
        "timer.syncWindow": step,
        "timer.syncDelay": step,
        "timer.shockAbort": step,
        "timer.instrMsg": step,
        "timer.metResume": step,
        "timer.cprSecond": step,
        "timer.modeSecond": step,
        "timer.autoWarning": step,
        "timer.block": step,
        "timer.chargeDelay": step,
        "timer.preShock": step,
        "timer.preShockTock": step,
        "timer.deliverPrompt": step,
        "timer.internalDischarge": step,
        "timer.note": step,
        "timer.aedCurves": step,
        "timer.aedPanel": step,
        "cpr.intervalReached": step,
      },
    },
  },
});
