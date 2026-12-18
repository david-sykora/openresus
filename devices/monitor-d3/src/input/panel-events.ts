import type {
  NavKnobPressEvent,
  NavKnobRotateCcwEvent,
  NavKnobRotateCwEvent,
} from "../machine/events.js";

/** The events of a turn or a press of the navigation knob. */
export type NavKnobEvent = NavKnobRotateCwEvent | NavKnobRotateCcwEvent | NavKnobPressEvent;

/**
 * The events of a turn of the navigation knob: one event per detent, so a turn of several detents
 * is several events, none of them accelerated (D3-CTL-050, D3-CTL-057).
 *
 * @param delta - Detents turned; positive is clockwise.
 * @returns One rotate event per detent, in order; none for 0.
 */
export function rotateEvents(
  delta: number,
): readonly (NavKnobRotateCwEvent | NavKnobRotateCcwEvent)[] {
  const detents = Math.abs(Math.round(delta));
  const event: NavKnobRotateCwEvent | NavKnobRotateCcwEvent =
    delta > 0 ? { type: "navKnob.rotateCw" } : { type: "navKnob.rotateCcw" };
  return Array.from({ length: detents }, () => event);
}

/**
 * The events of a key of the keyboard while the device stage has focus (D3-CTL-052): Arrow Down and
 * Right are one detent clockwise, Arrow Up and Left one detent counter-clockwise, Enter and Space a
 * knob press. A control that has focus itself handles Enter and the arrows, so those keys count only
 * when the stage itself has the focus.
 *
 * @param key - The `key` of the keyboard event.
 * @param stageFocused - Whether the stage element itself (not a control inside it) has the focus.
 * @returns The events to send in order; none for any other key.
 */
export function stageKeyEvents(key: string, stageFocused: boolean): readonly NavKnobEvent[] {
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
      return [{ type: "navKnob.press" }];
    default:
      return [];
  }
}
