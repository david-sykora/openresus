import { targetViewOf } from "../machine/input-view.js";
import { modeOf } from "../machine/selectors.js";
import {
  focusPanelItem,
  press,
  pressPanelItem,
  runningOn,
  turn,
} from "../machine/ui.test-support.js";
import { DEVICE_MENUS } from "./device-menus.js";
import { focusOrderOf } from "./panel-reducer.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ProfilePatch } from "../machine/ui.test-support.js";

/** Opens the menu of a parameter block of the main screen: the knob to the block, then a press. */
export function openBlockMenu(
  rig: MachineRig,
  block: "ecgBlock" | "spo2Block" | "prBlock" | "co2Block" | "nibpBlock",
): void {
  for (let step = 0; step < 20 && rig.snapshot().context.focus !== block; step += 1) {
    turn(rig, 1);
  }
  if (rig.snapshot().context.focus !== block) {
    throw new Error(`The block ${block} did not get the cursor`);
  }
  press(rig);
}

/** A running device in a mode on a profile, registered by the caller. */
export function runningWith(
  mode: "monitor" | "manual" | "pacer" | "aed",
  patch: ProfilePatch = {},
): MachineRig {
  return runningOn(mode, { therapyAccess: "direct", ...patch });
}

/** Opens a drop-down, moves the highlight by `steps` from where it starts and applies it. */
export function pick(rig: MachineRig, id: string, steps: number): void {
  pressPanelItem(rig, id);
  turn(rig, steps);
  press(rig);
}

/** Opens a drop-down and puts the highlight on the choice with the index, whatever the current one, then applies it. */
export function pickIndex(rig: MachineRig, id: string, index: number): void {
  pressPanelItem(rig, id);
  turn(rig, -20);
  turn(rig, index);
  press(rig);
}

/** The ids of the focusable controls of the open panel in the order of the knob. */
export function knobOrder(rig: MachineRig): readonly string[] {
  const { panel } = rig.snapshot().context;
  const definition = panel === undefined ? undefined : DEVICE_MENUS.get(panel.menu);
  if (definition === undefined) {
    throw new Error("No panel is open");
  }
  return focusOrderOf(
    definition,
    targetViewOf(rig.snapshot().context, modeOf(rig.snapshot()) ?? "monitor"),
  );
}

/** The ids of the items of a menu in a column, top to bottom. */
export function columnOf(menu: string, column: 0 | 1): readonly string[] {
  return (DEVICE_MENUS.get(menu)?.items ?? [])
    .filter((item) => item.column === column)
    .toSorted((first, second) => first.row - second.row)
    .map((item) => item.id);
}

export { focusPanelItem };
