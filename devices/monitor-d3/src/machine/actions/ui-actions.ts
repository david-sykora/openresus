import { assertEvent } from "xstate";

import type { MonitorD3Mode } from "@openresus/protocol";

import { accessDialogOf } from "../../dialogs/access-dialogs.js";
import { restoredFocus } from "../../input/overlay-input.js";
import { MAIN_MENU } from "../../menus/main-menu.js";
import { MARK_EVENT_MENU } from "../../menus/mark-event-menu.js";
import { openPanel } from "../../menus/panel-reducer.js";
import { base } from "../base-setup.js";
import { inputViewOf, targetViewOf } from "../input-view.js";
import { sessionTimeOf } from "../session-time.js";
import { modeAction } from "./input-actions.js";

import type { MenuId } from "../../menus/menu-types.js";
import type { ContextArgs, MachineContext } from "../context.js";
import type { MonitorD3Event } from "../events.js";
import type { ModeParams } from "./input-actions.js";

/** What an action that reads the event receives. */
interface EventArgs extends ContextArgs {
  readonly event: MonitorD3Event;
}

/** The context changes of the cursor after a panel or dialog closed: it returns to its element, or home (D3-SCR-066). */
export function closedAssign(
  context: MachineContext,
  mode: MonitorD3Mode,
): Partial<MachineContext> {
  return {
    panel: undefined,
    dialog: undefined,
    edit: undefined,
    focus: restoredFocus(inputViewOf(context, mode)),
  };
}

/** The context changes that open a panel: it replaces the open one or a dialog and discards an edit (D3-SCR-075, MN08, MN09, MN23). */
function openedAssign(
  context: MachineContext,
  mode: MonitorD3Mode,
  menu: MenuId,
): Partial<MachineContext> {
  const panel = openPanel(context.menus, menu, targetViewOf(context, mode));
  return panel === undefined ? {} : { panel, dialog: undefined, edit: undefined };
}

/** The knob's position as an access mode, or `undefined` when it is not at Manual Defib or Pacer. */
function accessModeOf(context: MachineContext): "manual" | "pacer" | undefined {
  return context.knob === "manual" || context.knob === "pacer" ? context.knob : undefined;
}

/** The actions of the cursor, the panels, the dialogs and the marks. */
export const uiActions = {
  /** D3-SCR-062: the cursor goes to the home of the mode at every mode entry. */
  cursorHome: modeAction(({ context, enqueue }, params: ModeParams) => {
    const view = inputViewOf(context, params.mode);
    enqueue.assign({ focus: view.homeId });
  }),

  /** D3-CTL-034, KN07, KN08: `menu` closes a dialog as `Cancel` and a panel, or else opens `Main Menu` (MN08, MN21). */
  menuKey: modeAction(({ context, enqueue }, params: ModeParams) => {
    if (context.dialog !== undefined) {
      enqueue.raise({ type: "dialog.close" });
    } else if (context.panel === undefined) {
      enqueue.assign(openedAssign(context, params.mode, MAIN_MENU));
    } else {
      enqueue.assign(closedAssign(context, params.mode));
    }
  }),

  /** D3-EVT-001, D3-EVT-002, D3-EVT-006, KN02, KN03, KN06: `event` closes what is open, marks `Generic` in AED, or opens `Mark Event`. */
  eventKey: modeAction(({ context, enqueue }, params: ModeParams) => {
    if (context.dialog !== undefined) {
      enqueue.raise({ type: "dialog.close" });
    } else if (context.panel !== undefined) {
      enqueue.assign(closedAssign(context, params.mode));
    } else if (params.mode === "aed") {
      enqueue.raise({ type: "event.mark", key: "generic" });
    } else {
      enqueue.assign(openedAssign(context, params.mode, MARK_EVENT_MENU));
    }
  }),

  /** MN06: a panel opens from the main screen (a press on a block). */
  openPanelEvent: modeAction(({ context, event, enqueue }, params: ModeParams) => {
    assertEvent(event, "panel.open");
    enqueue.assign(openedAssign(context, params.mode, event.menu));
  }),

  /** D3-PWR-072, D3-CTL-036: the dialog closes as its `Cancel` would, the cursor returns. */
  closeDialog: modeAction(({ context, enqueue }, params: ModeParams) => {
    enqueue.assign(closedAssign(context, params.mode));
  }),

  /** D3-PWR-071, D3-PWR-073: the knob asks for Manual Defib or Pacer; the dialog replaces a panel and discards an edit. */
  openAccessDialog: base.assign(({ context }) => {
    const target = accessModeOf(context);
    const access = context.profile.manual.therapyAccess;
    return target === undefined || access === "direct"
      ? {}
      : { dialog: accessDialogOf(access, target), panel: undefined, edit: undefined };
  }),

  /** D3-EVT-004: the mark is kept with the time of the press (the region `mark` times its 5 s, D3-EVT-009). */
  recordMark: base.assign(({ context, event }) => {
    assertEvent(event, "event.mark");
    return { mark: { key: event.key, markedAt: context.clock.now() } };
  }),

  /** D3-EVT-004, D3-EVT-011: exactly one `eventMarked` per mark, with the session time of the press. */
  sendEventMarked: ({ context, event }: EventArgs): void => {
    if (event.type === "event.mark") {
      context.sendAction({
        type: "eventMarked",
        eventKey: event.key,
        at: sessionTimeOf(context.clock),
      });
    }
  },
};
