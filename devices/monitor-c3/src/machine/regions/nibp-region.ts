import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** A key or jog event of an input that is not held by a prompt (Input routing, order 10). */
const onInput = { guard: "inputFree", actions: "nibpStep" } as const;

/** A short press of Home or Monitor closes the user interface (NB03, C3-CTL-054). */
const onShortPress = { guard: and(["inputFree", "shortPress"]), actions: "nibpStep" } as const;

/** PA52, Input routing order 7: a pacer prompt closes at the release of Monitor, which then closes the user interface. */
const onMonitorRelease = {
  guard: and(["noPowerPrompt", "ecg12Free", "shortPress"]),
  actions: "nibpStep",
} as const;

/** The step of the region, for events that no prompt holds back. */
const step = { actions: "nibpStep" } as const;

/**
 * The region `nibp` (NB01 to NB32): the NIBP user interface, the measurement and the interval. The
 * state is the part `nibp` of the context and its steps are pure functions (`nibp/`); this region
 * maps the events to them. The armed failure `nibpNextFailure` of the root context is handled by
 * the root, also while the device is off.
 */
export const nibpRegion = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "press.soft1": onInput,
        "press.soft2": onInput,
        "press.soft3": onInput,
        "press.soft4": onInput,
        "press.soft5": onInput,
        "press.soft6": onInput,
        "press.soft7": onInput,
        "dial.rotate": onInput,
        "dial.press": onInput,
        "press.back": onInput,
        "release.home": onShortPress,
        "release.monitor": onMonitorRelease,
        "mode.enterAed": step,
        "mode.enterManual": step,
        "mode.enterPacer": step,
        "patient.cuffOff": step,
        "server.nibpFailNow": step,
        "timer.nibpInflate": step,
        "timer.nibpDeflate": step,
        "timer.nibpResult": step,
        "timer.nibpNoCuff": step,
        "timer.nibpLockout": step,
        "timer.nibpText": step,
        "timer.nibpSecond": step,
        "timer.nibpClock": step,
      },
    },
  },
});
