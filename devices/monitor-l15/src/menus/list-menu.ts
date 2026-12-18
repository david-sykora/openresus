import type { MenuEvent } from "@openresus/device-sdk";
import type { EcgLeadSet } from "@openresus/protocol";

import { clampSizeIndex, leadList, LEAD_SIZES } from "../monitoring/index.js";

import type { Ch1Source, LeadEntry } from "../monitoring/index.js";
import type { MenuId } from "./menu-catalogue.js";

/**
 * The `Lead` and `Size` menus (L15-ECG-012, L15-ECG-003): a column of items
 * of which one is highlighted. The highlight is the selection: a press of
 * LEAD or SIZE and a turn of the speed dial move it one entry and select the
 * entry at once; a speed dial press closes the menu. There is no wrap
 * (OQ-155).
 */

/** An item of the `Lead` menu. */
export interface LeadItem {
  readonly kind: "lead";
  readonly entry: LeadEntry;
}

/** An item of the `Size` menu. */
export interface SizeItem {
  readonly kind: "size";
  /** Index into the list of sizes. */
  readonly index: number;
}

/** An item of a list menu. */
export type ListItem = LeadItem | SizeItem;

/** A list menu that is open. */
export interface ListMenu {
  readonly kind: "list";
  readonly id: Extract<MenuId, "lead" | "size">;
  readonly items: readonly ListItem[];
  /** Index of the highlighted item. */
  readonly highlighted: number;
}

/**
 * Opens the `Lead` menu with the current source highlighted.
 *
 * @param set - The connected ECG cable; it decides the entries (L15-ECG-012).
 * @param current - What channel 1 shows.
 * @param pacing - The pacer is on: `Paddles` is not an entry (L15-PAC-032, EC03 to EC05, OQ-161).
 * @returns The menu.
 */
export function createLeadMenu(set: EcgLeadSet, current: Ch1Source, pacing = false): ListMenu {
  const items = leadList(set)
    .filter((entry) => !(pacing && entry.kind === "source" && entry.source === "paddles"))
    .map((entry): ListItem => ({ kind: "lead", entry }));
  const highlighted = items.findIndex(
    (item) => item.kind === "lead" && item.entry.kind === "source" && item.entry.source === current,
  );
  return { kind: "list", id: "lead", items, highlighted: Math.max(0, highlighted) };
}

/**
 * Opens the `Size` menu with the current size highlighted; the size does not change (L15-ECG-003).
 *
 * @param sizeIndex - Index of the current size.
 * @returns The menu.
 */
export function createSizeMenu(sizeIndex: number): ListMenu {
  const items = LEAD_SIZES.map((_size, index): ListItem => ({ kind: "size", index }));
  return { kind: "list", id: "size", items, highlighted: clampSizeIndex(sizeIndex) };
}

/**
 * Moves the highlight.
 *
 * @param menu - The open menu.
 * @param delta - Entries down (positive) or up (negative); the highlight stops at both ends.
 * @returns The menu with the highlight moved.
 */
export function moveHighlight(menu: ListMenu, delta: -1 | 1): ListMenu {
  return itemAt(menu, menu.highlighted + delta) === undefined
    ? menu
    : { ...menu, highlighted: menu.highlighted + delta };
}

/** The item at an index; `undefined` outside the list (no wrap, OQ-155). */
function itemAt(menu: ListMenu, index: number): ListItem | undefined {
  return index < 0 || index >= menu.items.length ? undefined : menu.items.at(index);
}

/**
 * The item that is highlighted.
 *
 * @param menu - The open menu.
 * @returns The item; `undefined` for an empty menu.
 */
export function highlightedItem(menu: ListMenu): ListItem | undefined {
  return itemAt(menu, menu.highlighted);
}

/**
 * Applies a dial turn, a dial press, HOME or the timeout to a list menu.
 *
 * @param menu - The open menu.
 * @param event - The input.
 * @returns The menu after a turn; `undefined` when the menu closed (dial press, HOME, timeout).
 */
export function stepList(menu: ListMenu, event: MenuEvent): ListMenu | undefined {
  if (event.type !== "rotate") {
    return undefined;
  }
  const direction = event.delta < 0 ? -1 : 1;
  let next = menu;
  for (let step = 0; step < Math.abs(event.delta); step += 1) {
    next = moveHighlight(next, direction);
  }
  return next;
}
