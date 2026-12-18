import { entryOf } from "../../lookup.js";
import { WINDOW_MENUS, ICON_SLOT_TAB } from "../../menus/catalogue.js";
import { panelStep } from "../../menus/panel-reducer.js";
import { base } from "../base-setup.js";
import { CLOSED_PANEL, applyOutcome, panelEnvironment, panelOutcome } from "../panel-outcome.js";

import type { PanelEvent } from "../../menus/panel-events.js";
import type { MonitorB8Event } from "../events.js";

/** The types of the panel events (`panel.valueSet` is raised by the panel, not handled by it). */
const PANEL_EVENT_TYPES: ReadonlySet<string> = new Set([
  "panel.open",
  "panel.tab",
  "panel.activate",
  "panel.exit",
  "panel.listRow",
  "panel.listScroll",
  "panel.listDismiss",
  "panel.step",
]);

function isPanelEvent(event: MonitorB8Event): event is PanelEvent {
  return PANEL_EVENT_TYPES.has(event.type);
}

/**
 * The panel event a machine event stands for (UI01, UI02): a window opens its menu (B8-SCR-044),
 * the icon slot the `Alarms Setup` menu at `Audible & Visual` (B8-SCR-020); the panel events are
 * themselves.
 */
function panelEventOf(event: MonitorB8Event): PanelEvent | undefined {
  if (event.type === "window.open") {
    return { type: "panel.open", menu: entryOf(WINDOW_MENUS, event.window) };
  }
  if (event.type === "alarmsSetup.open") {
    return { type: "panel.open", menu: "alarmsSetup", tab: ICON_SLOT_TAB };
  }
  return isPanelEvent(event) ? event : undefined;
}

/** The actions of the menu panel (02, "Menu panel", "Focus and input", "UI state transitions"). */
export const panelActions = {
  /** UI01 to UI08, B8-SCR-077, B8-SCR-083 to B8-SCR-087, B8-SCR-090: a panel event runs through the reducer. */
  panelEvent: base.enqueueActions(({ context, event, enqueue }) => {
    const input = panelEventOf(event);
    if (input === undefined) {
      return;
    }
    const outcome = panelOutcome(
      context,
      panelStep(context.panel, input, panelEnvironment(context)),
    );
    applyOutcome(outcome, enqueue);
  }),

  /** UI03, UI11, B8-CTL-032: Home or Escape closes the panel at once, in any of its states; with nothing open it does nothing. */
  closePanel: base.enqueueActions(({ context, enqueue }) => {
    if (context.panel === undefined) {
      return;
    }
    applyOutcome(panelOutcome(context, CLOSED_PANEL), enqueue);
  }),
};
