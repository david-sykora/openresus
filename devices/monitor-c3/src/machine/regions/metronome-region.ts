import { and } from "xstate";

import { machineSetup } from "../machine-setup.js";

/** The step of the region, for events that no prompt holds back. */
const step = { actions: "metronomeStep" } as const;

/** CP20: `Metr. off` in monitoring mode: the key acts when its label is shown and no prompt holds the keys (C3-CPR-023). */
const onMetronomeOff = {
  guard: and(["inputFree", "metronomeOffLabelled"]),
  actions: "metronomeStep",
} as const;

/**
 * The region `metronome` (CP13 to CP25): the CPR metronome with its pause at ready, the stop at
 * pacer entry and at switch-off and the autostart at the entry of manual and AED mode. The state is the
 * part `metronome` of the context and its steps are pure functions (`metronome/`); this region
 * maps the events to them; the pauses of the AED analysis and charge come from the region `therapy`. Leaving the region with the mission
 * stops a metronome that is on, with its action and line, before the tones and timers end.
 */
export const metronomeRegion = machineSetup.createStateConfig({
  initial: "active",
  exit: "metronomeLeave",
  states: {
    active: {
      on: {
        "softkeyMenu.apply": step,
        "softkeyMenu.number": step,
        "manual.entered": step,
        "mode.enterAed": step,
        "metronome.pause": step,
        "metronome.resume": step,
        "metronome.stop": step,
        "mode.enterPacer": step,
        "press.soft7": onMetronomeOff,
        "timer.tock": step,
        "timer.ventilation": step,
        "timer.ventCue": step,
      },
    },
  },
});
