import type { SoftkeySlot } from "../menus/softkey-menu.js";

/** The keys and softkeys of the front panel by the suffix of their events (13-statechart, "Events"). */
export const KEY_NAMES = [
  "on",
  "aed",
  "manual",
  "analyse",
  "charge",
  "shock",
  "monitor",
  "pacer",
  "browser",
  "back",
  "home",
  "alarm",
  "event",
  "soft1",
  "soft2",
  "soft3",
  "soft4",
  "soft5",
  "soft6",
  "soft7",
] as const;

/** A control of the front panel (C3-CTL-053). */
export type KeyName = (typeof KEY_NAMES)[number];

/** The keys with a held action: `press` starts a 3 s timer, a `release` before it is a short press (C3-CTL-054). */
export const HOLD_KEYS = ["monitor", "home", "browser", "event", "alarm"] as const;

/** A key that has a held action. */
export type HoldKey = (typeof HOLD_KEYS)[number];

/** The key down event of a control. */
export type PressType = `press.${KeyName}`;

/** The key up event of a control. */
export type ReleaseType = `release.${KeyName}`;

const SOFTKEY_SLOTS: ReadonlyMap<string, SoftkeySlot> = new Map<string, SoftkeySlot>([
  ["press.soft1", 1],
  ["press.soft2", 2],
  ["press.soft3", 3],
  ["press.soft4", 4],
  ["press.soft5", 5],
  ["press.soft6", 6],
  ["press.soft7", 7],
]);

/**
 * The softkey a key-down event belongs to.
 *
 * @param type - The type of an event.
 * @returns The slot 1 to 7, or `undefined` when the event is not a softkey press.
 */
export function softkeySlotOf(type: string): SoftkeySlot | undefined {
  return SOFTKEY_SLOTS.get(type);
}

const HOLD_KEY_OF_TYPE: ReadonlyMap<string, HoldKey> = new Map<string, HoldKey>(
  HOLD_KEYS.flatMap((key) => [
    [`press.${key}`, key],
    [`release.${key}`, key],
    [`timer.hold.${key}`, key],
  ]),
);

/**
 * The held-action key an event is about.
 *
 * @param type - The type of an event: a press, release or hold timer of a key with a held action.
 * @returns The key, or `undefined` for any other event.
 */
export function holdKeyOf(type: string): HoldKey | undefined {
  return HOLD_KEY_OF_TYPE.get(type);
}
