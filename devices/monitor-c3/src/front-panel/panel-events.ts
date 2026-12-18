import type { DialRotateEvent } from "../machine/events.js";
import type { KeyName, MachineEvent } from "../machine/index.js";

/**
 * The event of a control going down (C3-CTL-053).
 *
 * @param key - The control.
 * @returns `press.<key>`.
 */
export function pressEvent(key: KeyName): MachineEvent {
  return { type: `press.${key}` };
}

/**
 * The event of a control coming up (C3-CTL-053).
 *
 * @param key - The control.
 * @returns `release.<key>`.
 */
export function releaseEvent(key: KeyName): MachineEvent {
  return { type: `release.${key}` };
}

/**
 * The events of a turn of the jog dial: one event per detent, so a turn of several detents is
 * several events, none of them accelerated (C3-CTL-040, C3-CTL-041).
 *
 * @param delta - Detents turned; positive is clockwise.
 * @returns One `dial.rotate` event per detent; none for 0.
 */
export function rotateEvents(delta: number): readonly DialRotateEvent[] {
  const direction = delta > 0 ? 1 : -1;
  const detents = Math.abs(Math.round(delta));
  return Array.from({ length: detents }, (): DialRotateEvent => ({
    type: "dial.rotate",
    delta: direction,
  }));
}

/** The key that a keyboard key stands for when the stage has focus (C3-CTL-052, OQ-511). */
const KEYBOARD_KEYS: ReadonlyMap<string, KeyName> = new Map<string, KeyName>([
  ["Escape", "home"],
  ["Backspace", "back"],
]);

/**
 * The events of a key of the keyboard while the device stage has focus (C3-CTL-052): Arrow Down is
 * one detent clockwise, Arrow Up one counter-clockwise, Enter presses the jog dial, Escape is a
 * Home short press and Backspace is Back (OQ-511). A control that has focus itself handles Enter
 * and the arrows, so those three count only when the stage itself has the focus.
 *
 * @param key - The `key` of the keyboard event.
 * @param stageFocused - Whether the stage element itself (not a control inside it) has the focus.
 * @returns The events to send in order; none for any other key.
 */
export function stageKeyEvents(key: string, stageFocused: boolean): readonly MachineEvent[] {
  const named = KEYBOARD_KEYS.get(key);
  if (named !== undefined) {
    return [pressEvent(named), releaseEvent(named)];
  }
  if (!stageFocused) {
    return [];
  }
  switch (key) {
    case "ArrowDown":
      return rotateEvents(1);
    case "ArrowUp":
      return rotateEvents(-1);
    case "Enter":
      return [{ type: "dial.press" }];
    default:
      return [];
  }
}
