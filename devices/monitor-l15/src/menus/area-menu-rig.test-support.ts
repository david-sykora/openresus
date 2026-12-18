import { currentLevel, menuValue } from "@openresus/device-sdk";
import type { MenuValue } from "@openresus/device-sdk";

import { powerOn, send, snapshotOf, startMachine } from "../machine/harness.test-support.js";
import { OUTLINE_ORDER } from "../machine/outline.js";

import type { OutlineArea } from "../machine/context.js";
import type { Harness, HarnessOptions } from "../machine/harness.test-support.js";
import type { DefinedMenu } from "./menu-engine.js";

/** A device in the home screen after the boot sequence, ready for the speed dial. */
export function homeMachine(options: HarnessOptions = {}): Harness {
  const harness = startMachine(options);
  powerOn(harness);
  return harness;
}

/** Turns the speed dial by `times` detents. */
export function turn(harness: Harness, delta: -1 | 1, times = 1): void {
  for (let step = 0; step < times; step += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
}

/** Presses the speed dial. */
export function pressDial(harness: Harness): void {
  send(harness, { type: "dial.press" });
}

/** Outlines an area with the speed dial and presses it, which opens its menu (UI01 to UI03). */
export function openAreaMenu(harness: Harness, area: OutlineArea): void {
  turn(harness, 1, OUTLINE_ORDER.indexOf(area) + 1);
  pressDial(harness);
}

/** The menu that is open, as a menu of the SDK menu model. */
export function definedMenu(harness: Harness): DefinedMenu {
  const { menu } = snapshotOf(harness).context;
  if (menu?.kind !== "defined") {
    throw new Error(`Expected a defined menu, got ${menu?.kind ?? "none"}`);
  }
  return menu;
}

/** The ID of the menu that is open; `undefined` when none is. */
export function openMenuId(harness: Harness): string | undefined {
  return snapshotOf(harness).context.menu?.id;
}

/** The ID of the highlighted row of the open menu. */
export function highlightedRow(harness: Harness): string | undefined {
  const level = currentLevel(definedMenu(harness).state);
  return level.menu.items.at(level.highlighted)?.id;
}

/** The IDs of the rows of the open menu, top to bottom. */
export function rowIds(harness: Harness): readonly string[] {
  return currentLevel(definedMenu(harness).state).menu.items.map((item) => item.id);
}

/** The committed value of a row of the open menu. */
export function rowValue(harness: Harness, rowId: string): MenuValue | undefined {
  const { state } = definedMenu(harness);
  const item = currentLevel(state).menu.items.find((entry) => entry.id === rowId);
  return item?.kind === "valueChoice" || item?.kind === "numericRange"
    ? menuValue(state, item)
    : undefined;
}

/** What is being edited in the open menu: a drop-down, a value bar or nothing. */
export function editingKind(harness: Harness): "choice" | "numeric" | undefined {
  return definedMenu(harness).state.editing?.kind;
}

/** The value of the highlighted entry of the open drop-down. */
export function dropDownValue(harness: Harness): string | undefined {
  const { editing } = definedMenu(harness).state;
  return editing?.kind === "choice"
    ? editing.item.choices.at(editing.highlighted)?.value
    : undefined;
}

/** The values of all entries of the open drop-down, top to bottom. */
export function dropDownValues(harness: Harness): readonly string[] {
  const { editing } = definedMenu(harness).state;
  return editing?.kind === "choice" ? editing.item.choices.map((choice) => choice.value) : [];
}

/**
 * Chooses an entry of a choice row: opens its drop-down on the highlighted row, moves to the
 * entry and presses (UI11, UI12).
 *
 * @param harness - The running machine with the menu open and the row highlighted.
 * @param value - The value of the entry to choose.
 */
export function chooseEntry(harness: Harness, value: string): void {
  pressDial(harness);
  const values = dropDownValues(harness);
  const target = values.indexOf(value);
  const current = values.indexOf(dropDownValue(harness) ?? "");
  turn(harness, target < current ? -1 : 1, Math.abs(target - current));
  pressDial(harness);
}

/** Whether the machine processed an event of this type so far, one it raised itself included. */
export function sawEvent(harness: Harness, type: string): boolean {
  return harness.events.includes(type);
}
