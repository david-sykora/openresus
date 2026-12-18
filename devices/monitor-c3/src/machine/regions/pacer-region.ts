import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** An event the pacer takes whatever a prompt does: the modes, the patient, the QRS and the timers. */
const step = { actions: "pacerStep" } as const;

/** A key, softkey or jog event: a power prompt or the access code holds it back, so does the open 12-lead ECG; a pacer prompt takes it itself (Input routing, orders 4 to 7 and 10). */
const onInput = { guard: and(["noPowerPrompt", "ecg12Free"]), actions: "pacerStep" } as const;

/** The short press of Home and Monitor, at the release (C3-CTL-054): Home ends a selection (PA09, PA50) and closes a prompt, Monitor closes a prompt (PA52). */
const onShortRelease = {
  guard: and(["noPowerPrompt", "ecg12Free", "shortPress"]),
  actions: "pacerStep",
} as const;

/**
 * The region `pacer` (PA01 to PA56): the external pacer with its therapy state, its panel and its
 * prompts. The state is the part `pacer` of the context and its steps are pure functions
 * (`pacer/`); this region maps the events to them. An active pacer keeps running in monitoring
 * mode. Leaving the region with the mission reports an active pacer as off, before the power
 * action.
 */
export const pacerRegion = machineSetup.createStateConfig({
  initial: "active",
  exit: "pacerLeave",
  states: {
    active: {
      on: {
        "mode.enterMonitoring": step,
        "mode.enterAed": step,
        "mode.enterManual": step,
        "mode.enterPacer": step,
        "mode.leftPacer": step,
        "manual.entered": step,
        "press.pacer": onInput,
        "press.aed": onInput,
        "press.analyse": onInput,
        "press.manual": onInput,
        "press.charge": onInput,
        "press.shock": onInput,
        "press.on": onInput,
        "press.back": onInput,
        "press.soft3": onInput,
        "press.soft4": onInput,
        "press.soft5": onInput,
        "press.soft6": onInput,
        "press.soft7": onInput,
        "dial.rotate": onInput,
        "dial.press": onInput,
        "release.home": onShortRelease,
        "release.monitor": onShortRelease,
        "patient.padsOn": step,
        "patient.padsOff": step,
        "patient.cableOn": step,
        "patient.cableOff": step,
        "patient.leadOn": step,
        "patient.leadOff": step,
        "patient.ecgCableOn": step,
        "patient.ecgCableOff": step,
        "patient.qrs": step,
        "timer.pacerPulse": step,
        "timer.pacerSelect": step,
        "timer.pacerPrompt": step,
        "timer.fixPrompt": step,
        "timer.pacerNote": step,
      },
    },
  },
});
