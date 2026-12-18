import type { HomeKeyEvent, KnobPressEvent, KnobRotateEvent } from "../machine/events.js";

/**
 * The events of a turn of the knob: one event per detent, so a turn of several detents is several
 * events, none of them accelerated (B8-CTL-030, B8-CTL-038).
 *
 * @param delta - Detents turned; positive is clockwise.
 * @returns One `knob.rotate` event per detent; none for 0.
 */
export function rotateEvents(delta: number): readonly KnobRotateEvent[] {
  const direction = delta > 0 ? 1 : -1;
  const detents = Math.abs(Math.round(delta));
  return Array.from({ length: detents }, (): KnobRotateEvent => ({
    type: "knob.rotate",
    delta: direction,
  }));
}

/** The events of a key of the keyboard. */
export type StageKeyEvent = KnobRotateEvent | KnobPressEvent | HomeKeyEvent;

/**
 * The events of a key of the keyboard while the device stage has focus (B8-CTL-032): Arrow Down and
 * Right are one detent clockwise, Arrow Up and Left one counter-clockwise, Enter and Space a knob
 * press, Escape the `Home` key. A control that has focus itself
 * handles Enter and the arrows, so those keys count only when the stage itself has the focus.
 *
 * @param key - The `key` of the keyboard event.
 * @param stageFocused - Whether the stage element itself (not a control inside it) has the focus.
 * @returns The events to send in order; none for any other key.
 */
export function stageKeyEvents(key: string, stageFocused: boolean): readonly StageKeyEvent[] {
  if (key === "Escape") {
    return [{ type: "key.home" }];
  }
  if (!stageFocused) {
    return [];
  }
  switch (key) {
    case "ArrowDown":
    case "ArrowRight":
      return rotateEvents(1);
    case "ArrowUp":
    case "ArrowLeft":
      return rotateEvents(-1);
    case "Enter":
    case " ":
      return [{ type: "knob.press" }];
    default:
      return [];
  }
}
