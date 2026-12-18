import { assertEvent } from "xstate";

import {
  confirmEdit,
  discardEdit,
  highlightedRow,
  moveRow,
  openContextMenu,
  startEdit,
  stepCandidate,
} from "../../menus/context-menu.js";
import { fieldOrderOf, stepField } from "../../menus/field-order.js";
import { wrapIndex } from "../../menus/list-menu.js";
import { base } from "../base-setup.js";
import { HIGHLIGHT_MS, MENU_MS } from "../constants.js";
import { menuViewOf } from "../menu-view.js";
import { startTimer, stopTimer } from "../timers.js";

import type { UiContext } from "../context.js";

/** The `ui` part of the context with fields replaced. */
function withUi(ui: UiContext, patch: Partial<UiContext>): UiContext {
  return { ...ui, ...patch };
}

/** No highlight and no menu: the state of `ui.idle` (UI03, UI18, UI22, UI23). */
const CLOSED: Partial<UiContext> = {
  highlight: undefined,
  menu: undefined,
  list: undefined,
  softkeyMenu: undefined,
};

/** The actions of the field highlight, the parameter and curve context menus, the main menu and the submenus. */
export const uiFieldActions = {
  /** UI01, UI02: a detent moves the highlight in the order of the mode; the first one starts at curve field 1. */
  moveHighlight: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    const highlight = stepField(fieldOrderOf(context.mode), context.ui.highlight, event.delta);
    enqueue.assign({ ui: withUi(context.ui, { highlight }) });
    enqueue(startTimer("highlight", HIGHLIGHT_MS));
  }),

  /** UI03, UI04: the highlight is removed. */
  removeHighlight: base.assign(({ context }) => ({
    ui: withUi(context.ui, { highlight: undefined }),
  })),

  /** UI22, UI23, UI30, UI31, UI41 and the others: everything closes, an unconfirmed value is discarded. */
  closeAllMenus: base.assign(({ context }) => ({ ui: withUi(context.ui, CLOSED) })),

  /** UI07: the jog press on a highlighted field opens its context menu with the first row highlighted. */
  openFieldMenu: base.enqueueActions(({ context, enqueue }) => {
    const { highlight } = context.ui;
    const rows =
      highlight === undefined
        ? undefined
        : context.hooks.contextMenu(highlight, menuViewOf(context));
    if (highlight !== undefined && rows !== undefined) {
      enqueue.assign({ ui: withUi(context.ui, { menu: openContextMenu(highlight, rows) }) });
      enqueue(stopTimer("highlight"));
      enqueue(startTimer("menu", MENU_MS));
    }
  }),

  /** UI08: the row highlight moves and stops at the ends. */
  moveMenuRow: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    if (context.ui.menu !== undefined) {
      enqueue.assign({ ui: withUi(context.ui, { menu: moveRow(context.ui.menu, event.delta) }) });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI09, MO10: a jog press on a value row starts editing it. */
  startRowEdit: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.menu !== undefined) {
      enqueue.assign({ ui: withUi(context.ui, { menu: startEdit(context.ui.menu) }) });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI11, MO11: a detent shows the next or previous value. */
  stepRowEdit: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    if (context.ui.menu !== undefined) {
      enqueue.assign({
        ui: withUi(context.ui, { menu: stepCandidate(context.ui.menu, event.delta) }),
      });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI12, UI13, MO12: the value applies; the owning area gets `menu.select`; a closing row closes the menu. */
  confirmRowEdit: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.menu === undefined) {
      return;
    }
    const confirmation = confirmEdit(context.ui.menu);
    if (confirmation.selection !== undefined) {
      enqueue.raise({ type: "menu.select", ...confirmation.selection });
    }
    enqueue.assign({
      ui: withUi(context.ui, { menu: confirmation.closes ? undefined : confirmation.menu }),
    });
    enqueue(
      confirmation.closes ? startTimer("highlight", HIGHLIGHT_MS) : startTimer("menu", MENU_MS),
    );
    if (confirmation.closes) {
      enqueue(stopTimer("menu"));
    }
  }),

  /** UI14, MO14: Back leaves editing and keeps the value as before. */
  discardRowEdit: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.menu !== undefined) {
      enqueue.assign({ ui: withUi(context.ui, { menu: discardEdit(context.ui.menu) }) });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI10: an action row acts (`menu.action`); the menu closes with `closeFieldMenu`. */
  runRowAction: base.enqueueActions(({ context, enqueue }) => {
    const row = context.ui.menu === undefined ? undefined : highlightedRow(context.ui.menu);
    if (context.ui.menu !== undefined && row !== undefined) {
      enqueue.raise({ type: "menu.action", field: context.ui.menu.field, rowId: row.id });
    }
  }),

  /** UI15, UI42: the menu closes, the field stays highlighted for 10 s. */
  closeFieldMenu: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ ui: withUi(context.ui, { menu: undefined }) });
    enqueue(stopTimer("menu"));
    enqueue(startTimer("highlight", HIGHLIGHT_MS));
  }),

  /** MO08, MO13, UI20: the Not Implemented notice is asked for; the menu stays open and its timer restarts. */
  askForNotice: base.enqueueActions(({ enqueue }) => {
    enqueue.raise({ type: "notice.show" });
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI05: the main menu opens with the first item (`Alarms`) highlighted. */
  openMainMenu: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ ui: withUi(context.ui, { list: { item: 0, entry: undefined } }) });
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI16: the main menu highlight moves one item and wraps. */
  moveMainItem: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    if (context.ui.list !== undefined) {
      const item = wrapIndex(context.ui.list.item, event.delta, context.hooks.mainMenu.length);
      enqueue.assign({ ui: withUi(context.ui, { list: { item, entry: undefined } }) });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI17: a jog press opens the submenu of the item with its first entry highlighted. */
  openSubMenu: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.list !== undefined) {
      enqueue.assign({
        ui: withUi(context.ui, { list: { item: context.ui.list.item, entry: 0 } }),
      });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI19: the submenu highlight moves one entry and wraps. */
  moveSubEntry: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    const { list } = context.ui;
    const item = list === undefined ? undefined : context.hooks.mainMenu.at(list.item);
    if (list?.entry !== undefined && item !== undefined) {
      const length = context.hooks.subMenu(item.id).length;
      enqueue.assign({
        ui: withUi(context.ui, {
          list: { item: list.item, entry: wrapIndex(list.entry, event.delta, length) },
        }),
      });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** UI21: Back closes the submenu; its item stays highlighted. */
  closeSubMenu: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.list !== undefined) {
      enqueue.assign({
        ui: withUi(context.ui, { list: { item: context.ui.list.item, entry: undefined } }),
      });
    }
    enqueue(startTimer("menu", MENU_MS));
  }),

  /** NI32, C3-OPT-036, C3-SCR-072: an input restarts the 30 s of an open main menu or submenu: a key press and a notice trigger. */
  restartListMenuTimer: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.list !== undefined) {
      enqueue(startTimer("menu", MENU_MS));
    }
  }),

  /** The timers of the menus stop with the menus. */
  stopMenuTimers: base.enqueueActions(({ enqueue }) => {
    enqueue(stopTimer("highlight"));
    enqueue(stopTimer("menu"));
    enqueue(stopTimer("softkeyMenu"));
  }),
};
