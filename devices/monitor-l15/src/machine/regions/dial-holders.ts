import { and, not, or, stateIn } from "xstate";

/** The Manual and AED states that take the speed dial before the home screen does (13-statechart, "Dial routing", orders 3 and 4). */
const holdsDial = or([
  /** A dialog of the Manual access: the dial turns and presses inside it (TH055 to TH062). */
  "dialogOpen",
  stateIn({ on: { therapy: { manual: "energySelect" } } }),
  stateIn({ on: { therapy: { manual: "charging" } } }),
  stateIn({ on: { therapy: { manual: "charged" } } }),
  /** The pacing dialog: the dial changes the shown value by 5 (PC08). */
  stateIn({ on: { pacer: { on: { view: "dialog" } } } }),
  /** The AED charge, until it is done: the dial press disarms it (TH026, TH038, TH040). */
  stateIn({ on: { therapy: { aed: "shockAdvised" } } }),
  stateIn({ on: { therapy: { aed: "chargeComplete" } } }),
  stateIn({ on: { therapy: { aed: "charged" } } }),
]);

/** The speed dial moves the outline: no menu is open and no therapy state holds the dial (`dialFree`). */
export const dialFreeGuard = and(["dialFree", not(holdsDial)]);

/** The press of the speed dial opens the menu of the outlined area (UI03, UI04): the dial is free and the area has a menu. */
export const outlineMenuGuard = and(["outlineOpensMenu", not(holdsDial)]);
