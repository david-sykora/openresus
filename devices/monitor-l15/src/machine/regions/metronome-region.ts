import { and, not, stateIn } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** The Manual state `manual.discharge`: no control acts during the 0.3 s of the discharge display (07-manual-therapy, control matrix). */
const discharging = stateIn({ on: { therapy: { manual: "discharge" } } });

/** The CPR key acts: Manual mode, no pacing (ME14) and not during the discharge display. */
const cprKeyActs = and(["manualMode", not("pacerOn"), not(discharging)]);

/** ME01: CPR starts the metronome with a menu: the four ratios are not all equal. */
const startsWithMenu = and([cprKeyActs, "metronomeSetupOn", not("cprRatiosEqual")]);

/** ME02: CPR starts the metronome without a menu: the four ratios are equal. */
const startsWithoutMenu = and([cprKeyActs, "metronomeSetupOn", "cprRatiosEqual"]);

/** ME04: CPR stops the running metronome; the four ratios are equal. */
const toggleStops = and([cprKeyActs, "cprRatiosEqual"]);

/** ME03: CPR reopens the menu of the running metronome; the menu is closed and the ratios differ. */
const reopensMenu = and([cprKeyActs, "menuClosed", not("cprRatiosEqual")]);

/** The rows of the `CPR Metronome` menu and the stop, as raised by the `ui` region (UI16, UI17). */
const selectsStop = "cprSelectsStop";
const selectsOtherSetting = "cprSelectsOtherSetting";

/**
 * The `metronome` region (ME01 to ME15): the CPR metronome of the Manual mode, with the entry
 * points `metronome.start`, `metronome.stop` and `metronome.silenceToggle` that the AED protocol
 * uses. It is `off`, `running` (`compressions` with a tock every 600 ms, or
 * `ventilations` while the compressions pause) or `silenced`.
 */
export const metronomeRegion = machineSetup.createStateConfig({
  initial: "off",
  states: {
    off: {
      on: {
        "press.cpr": [
          /** ME14: refused while pacing; the refusal itself is PC24 of the pacer region. */
          { guard: "pacerOn" },
          /** ME01 */
          {
            guard: startsWithMenu,
            target: "running",
            actions: ["startMetronome", "openCprMenu"],
          },
          /** ME02 */
          { guard: startsWithoutMenu, target: "running", actions: "startMetronome" },
          /** ME13 and ME15: outside the Manual mode, or with the setup `Metronome` off, nothing happens. */
        ],
        /** ME08: the setup `Metronome` off keeps the AED interval silent (OQ-184). */
        "metronome.start": {
          guard: "metronomeSetupOn",
          target: "running",
          actions: "startMetronome",
        },
      },
    },
    running: {
      initial: "compressions",
      on: {
        "press.cpr": [
          /** ME14 */
          { guard: "pacerOn" },
          /** ME04 */
          { guard: toggleStops, target: "off", actions: "stopMetronome" },
          /** ME03 */
          { guard: reopensMenu, actions: "openCprMenu" },
        ],
        "cpr.select": [
          /** ME06 */
          { guard: selectsStop, target: "off", actions: "stopMetronome" },
          /** ME05 */
          { guard: selectsOtherSetting, actions: "changeSetting" },
        ],
        /** ME07 */
        "metronome.stop": { target: "off", actions: "stopMetronome" },
        /** ME09 */
        "metronome.silenceToggle": { target: "silenced", actions: "silenceMetronome" },
      },
      states: {
        /** The first tock sounds at once on entry; ME10 and ME11 follow every 600 ms. */
        compressions: {
          entry: "firstTock",
          exit: machineSetup.cancel("tock"),
          on: {
            "timer.tock": [
              /** ME10 */
              { guard: "cycleOngoing", actions: "nextTock" },
              /** ME11: the cycle is complete and the compressions pause for the ventilations. */
              { guard: "pausesForVentilations", target: "ventilations" },
              /** ME11: a setting with an airway does not pause; the next cycle begins with its first tock. */
              { actions: "firstTock" },
            ],
          },
        },
        /** ME12: no tocks while the ventilations are given. */
        ventilations: { after: { ventilationPause: "compressions" } },
      },
    },
    silenced: {
      on: {
        /** ME09: the tocks resume with the first tock of a cycle. */
        "metronome.silenceToggle": "running",
        /** ME07 */
        "metronome.stop": { target: "off", actions: "stopMetronome" },
      },
    },
  },
});
