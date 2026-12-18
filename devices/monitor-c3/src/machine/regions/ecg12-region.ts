import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** The 12-lead ECG is open and no power prompt holds the input back (Input routing, orders 4 and 10). */
const OPEN_AND_FREE = and(["noPowerPrompt", "ecg12Open"]);

/** A key, softkey or jog event of the open 12-lead ECG (DG03 to DG24). */
const onInput = { guard: OPEN_AND_FREE, actions: "ecg12Step" } as const;

/** The short release of Monitor or Home closes the open 12-lead ECG (DG22); a hold that showed its function does not (C3-CTL-054). */
const onShortRelease = {
  guard: and([OPEN_AND_FREE, "shortPress"]),
  actions: "ecg12Step",
} as const;

/**
 * Manual and Charge close the open 12-lead ECG and act again (DG23), except in the power-down count when
 * the access code is required: they have no effect there and the 12-lead ECG stays (OQ-578).
 */
const onManualKey = [{ guard: and([OPEN_AND_FREE, "countBlocksCode"]) }, onInput] as const;

/**
 * DG01, DG02: `D-ECG` in the monitoring line opens the preview or shows the refusal while the
 * pacer is active; otherwise the open 12-lead ECG takes the softkey.
 */
const onSoftkey5 = [
  onInput,
  { guard: and(["inputFree", "monitoringMode", "softkeyIsEcg12"]), actions: "ecg12Step" },
] as const;

/**
 * The region `ecg12` (DG01 to DG27): the diagnostic ECG with its preview, patient dialog, analysis
 * and measured state. The state is the part `ecg12` of the context and its steps are pure functions
 * (`ecg12/`); this region maps the events to them. While it is open no other region acts on the
 * softkeys, the jog dial, Back and the keys it takes (`ecg12Free`, Input routing order 10); a power
 * prompt takes them first and they reach the 12-lead ECG when it closes as `Cancel` (PW20). The timers
 * run under a prompt. Leaving the region with the mission ends the 12-lead ECG without a record: the
 * timers stop in `endMission` and the state starts fresh (DG26, DG27).
 */
export const ecg12Region = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "press.soft1": onInput,
        "press.soft2": onInput,
        "press.soft3": onInput,
        "press.soft4": onInput,
        "press.soft5": onSoftkey5,
        "press.soft6": onInput,
        "press.soft7": onInput,
        "dial.rotate": onInput,
        "dial.press": onInput,
        "press.back": onInput,
        "release.home": onShortRelease,
        "release.monitor": onShortRelease,
        "press.aed": onInput,
        "press.analyse": onInput,
        "press.manual": onManualKey,
        "press.charge": onManualKey,
        "press.pacer": onInput,
        "pacer.start": { guard: "ecg12Open", actions: "ecg12Step" },
        "timer.ecg12Ready": { actions: "ecg12Step" },
        "timer.ecg12Analysis": { actions: "ecg12Step" },
      },
    },
  },
});

/**
 * The region `ecg12Send` (DG33 to DG37, C3-TX-007 to C3-TX-011): the simulated transmission that the
 * region `ecg12` starts with `ecg12.send`. It has no input of its own and goes on when the 12-lead ECG is
 * closed and in every mode.
 */
export const ecg12SendRegion = machineSetup.createStateConfig({
  initial: "active",
  states: {
    active: {
      on: {
        "ecg12.send": { actions: "ecg12SendStep" },
        "timer.ecg12Connect": { actions: "ecg12SendStep" },
        "timer.ecg12Send": { actions: "ecg12SendStep" },
        "timer.ecg12Result": { actions: "ecg12SendStep" },
        "timer.ecg12Flash": { actions: "ecg12SendStep" },
      },
    },
  },
});
