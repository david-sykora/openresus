import { closingRun, runItem } from "./menu-items.js";

import type { EventKey } from "../machine/events.js";
import type { MenuDefinition } from "./menu-types.js";

/** The id of the `Mark Event` panel. */
export const MARK_EVENT_MENU = "markEvent";

/** The six events with their menu labels (D3-EVT-003, D3-EVT-007): no G and no H (D3-OPT-023). */
const MARK_ITEMS = [
  { key: "generic", label: "device.monitorD3.menu.markEvent.a" },
  { key: "adrenalin", label: "device.monitorD3.menu.markEvent.b" },
  { key: "lidocaine", label: "device.monitorD3.menu.markEvent.c" },
  { key: "atropine", label: "device.monitorD3.menu.markEvent.d" },
  { key: "nitroglycerin", label: "device.monitorD3.menu.markEvent.e" },
  { key: "morphine", label: "device.monitorD3.menu.markEvent.f" },
] as const;

/** The rows of each of the two columns: A to C on the left, D to F on the right (OQ-2417). */
const ROWS = 3;

/**
 * `Mark Event` (D3-EVT-003): two columns of three buttons at the grid of D3-SCR-068 for n = 3
 * (pitch 48, items 40) and `Exit` alone; the knob goes down the left column, then the right one,
 * then `Exit`; a press marks the event and closes the menu (D3-EVT-004).
 */
export const MARK_EVENT_DEFINITION: MenuDefinition = {
  id: MARK_EVENT_MENU,
  titleKey: "device.monitorD3.menu.markEvent.title",
  footer: "exit",
  order: "columns",
  items: MARK_ITEMS.map((entry, index) =>
    runItem(entry.key, index < ROWS ? 0 : 1, index % ROWS, entry.label, () => {
      const key: EventKey = entry.key;
      return closingRun({ type: "event.mark", key });
    }),
  ),
};
