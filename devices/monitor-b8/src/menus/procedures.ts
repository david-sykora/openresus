import { buttonControl, menuOf } from "./controls.js";

import type { MenuDefinition } from "./menu-definition.js";

/** The left column of the Procedures menu, x 72 (B8-OPT-051). */
const LEFT_X = 72;

/** The right column, x 442 (B8-OPT-051). */
const RIGHT_X = 442;

/**
 * The Procedures menu (B8-OPT-050 to B8-OPT-057): no tabs. `Catheter Insertion` and `Wedge` are
 * disabled (B8-OPT-053, OQ-1324), `12 Lead, Analysis` raises `twelveLead.open` (B8-OPT-052)
 * and every other button shows the Not Implemented notice.
 */
export const PROCEDURES_MENU: MenuDefinition = menuOf({
  id: "procedures",
  titleKey: "device.monitorB8.menu.title.procedures",
  controls: [
    buttonControl(
      "cardiacOutput",
      { x: LEFT_X, row: 0 },
      "device.monitorB8.menu.button.cardiacOutput",
    ),
    buttonControl(
      "catheterInsertion",
      { x: LEFT_X, row: 1 },
      "device.monitorB8.menu.button.catheterInsertion",
      { enabled: false },
    ),
    buttonControl("wedge", { x: LEFT_X, row: 2 }, "device.monitorB8.menu.button.wedge", {
      enabled: false,
    }),
    buttonControl(
      "twelveLeadAnalysis",
      { x: LEFT_X, row: 3 },
      "device.monitorB8.menu.button.twelveLeadAnalysis",
      { outcome: { kind: "event", event: { type: "twelveLead.open" } } },
    ),
    buttonControl("stTrends", { x: LEFT_X, row: 4 }, "device.monitorB8.menu.button.stTrends"),
    buttonControl(
      "spirometryLoops",
      { x: LEFT_X, row: 5 },
      "device.monitorB8.menu.button.spirometryLoops",
    ),
    buttonControl("timers", { x: RIGHT_X, row: 0 }, "device.monitorB8.menu.button.timers"),
  ],
});
