import { and, not } from "xstate";

import { machineSetup } from "../machine-setup.js";

const raiseCodeRequest = machineSetup.raise({ type: "code.request" });
const raiseLeftAed = machineSetup.raise({ type: "mode.leftAed" });
const raiseLeftPacer = machineSetup.raise({ type: "mode.leftPacer" });

const enterMonitoring = [
  machineSetup.assign({ mode: "monitoring" }),
  machineSetup.raise({ type: "mode.enterMonitoring" }),
];
const enterAed = [
  machineSetup.assign({ mode: "aed" }),
  machineSetup.raise({ type: "mode.enterAed" }),
];
const enterManual = [
  machineSetup.assign({ mode: "manual" }),
  machineSetup.raise({ type: "mode.enterManual" }),
];
const enterPacer = [
  machineSetup.assign({ mode: "pacer" }),
  machineSetup.raise({ type: "mode.enterPacer" }),
];

/** The prompt does not hold the keys and no pacer asks first (OM05 to OM07). */
const FREE_OF_PACER = and(["inputFree", not("pacerActive")]);
/** The mode keys act when the manual panel is not switching in (OM10). */
const FREE_OF_MANUAL_ENTRY = and(["inputFree", not("manualEntering")]);

/** OM05: AED or Analyse selects AED mode and does not start an analysis. */
const toAed = { guard: and([FREE_OF_PACER, not("manualEntering")]), target: "aed" } as const;

/** OM06, MA02: Manual or Charge selects manual mode, or asks for the access code first (C3-PWR-085). */
const toManual = [
  { guard: and([FREE_OF_PACER, "manualCodeRequired"]), actions: raiseCodeRequest },
  { guard: FREE_OF_PACER, target: "manual" },
] as const;

/** OM07: the Pacer key selects pacer mode; no access code (C3-PWR-081). */
const toPacer = { guard: FREE_OF_MANUAL_ENTRY, target: "pacer" } as const;

/** OM08, OM09: a short press of Monitor selects monitoring mode. */
const toMonitoring = {
  // A pacer prompt closes at the same release as `No` or `Cancel` (PA52), so only a power prompt holds the key back.
  guard: and(["noPowerPrompt", "shortPress"]),
  target: "monitoring",
} as const;

/** OM13: the pacer was switched off for the key of a defibrillation mode; the mode entry follows, with the access code where required (C3-PAC-068, C3-PAC-092). */
const afterPacerSwitchOff = [
  { guard: "defibToAed", target: "aed" },
  { guard: and(["defibToManual", "manualCodeRequired"]), actions: raiseCodeRequest },
  { guard: "defibToManual", target: "manual" },
] as const;

/**
 * The region `mode` (OM01 to OM14): the device mode and the mode keys. It raises
 * `mode.enter<mode>`, which the other regions follow (UI41, SN06); the mode bodies live in their
 * own regions. The access code of manual mode opens the code prompt of the power region; a correct
 * code enters manual mode (OM11).
 */
export const modeRegion = machineSetup.createStateConfig({
  initial: "start",
  states: {
    /** OM01 to OM04: the start mode; a Manual start with the code required begins in monitoring mode (PW41). */
    start: {
      always: [
        { guard: "startsInAed", target: "aed" },
        { guard: and(["startsInManual", not("manualCodeRequired")]), target: "manual" },
        { target: "monitoring" },
      ],
    },
    monitoring: {
      entry: enterMonitoring,
      on: {
        "press.aed": toAed,
        "press.analyse": toAed,
        "press.manual": toManual,
        "press.charge": toManual,
        "press.pacer": toPacer,
        "pacer.defibConfirmed": afterPacerSwitchOff,
        "code.accepted": { target: "manual" },
      },
    },
    aed: {
      entry: enterAed,
      exit: raiseLeftAed,
      on: {
        "press.manual": toManual,
        "press.charge": toManual,
        "press.pacer": toPacer,
        "release.monitor": toMonitoring,
        "code.accepted": { target: "manual" },
      },
    },
    manual: {
      entry: enterManual,
      on: {
        "press.aed": toAed,
        "press.analyse": toAed,
        "press.pacer": toPacer,
        "release.monitor": toMonitoring,
      },
    },
    pacer: {
      entry: enterPacer,
      exit: raiseLeftPacer,
      on: {
        "press.aed": toAed,
        "press.analyse": toAed,
        "press.manual": toManual,
        "press.charge": toManual,
        "press.pacer": { guard: FREE_OF_MANUAL_ENTRY, target: "monitoring" },
        "release.monitor": toMonitoring,
        "pacer.defibConfirmed": afterPacerSwitchOff,
        "code.accepted": { target: "manual" },
      },
    },
  },
});
