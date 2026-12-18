import { assertEvent } from "xstate";

import { softkeyMenuFor } from "../../menus/area-hooks.js";
import {
  highlightedEntry,
  openSoftkeyMenu,
  rotateHighlight,
  startNumberEdit,
  stepNumberEdit,
  stepUp,
} from "../../menus/softkey-menu.js";
import { base } from "../base-setup.js";
import { SOFTKEY_MENU_MS } from "../constants.js";
import { softkeySlotOf } from "../keys.js";
import { menuViewOf } from "../menu-view.js";
import { startTimer, stopTimer } from "../timers.js";

import type { OpenSoftkeyMenu } from "../../menus/softkey-menu.js";
import type { MachineContext, UiContext } from "../context.js";
import type { SoftkeyMenuApplyEvent } from "../internal-events.js";

/** The change of the context that replaces the open softkey menu. */
interface UiPatch {
  readonly ui: UiContext;
}

function withMenu(context: MachineContext, softkeyMenu: OpenSoftkeyMenu | undefined): UiPatch {
  return { ui: { ...context.ui, softkeyMenu } };
}

/** The softkey menu that the softkey of a press event opens in the mode and setup of the context. */
function menuOpenedBy(context: MachineContext, type: string): OpenSoftkeyMenu | undefined {
  const slot = softkeySlotOf(type);
  const definition =
    slot === undefined ? undefined : softkeyMenuFor(context.hooks, menuViewOf(context), slot);
  return definition === undefined ? undefined : openSoftkeyMenu(definition);
}

/** The actions of the softkey context menus (UI24 to UI29, UI35, MO01 to MO05, CP01 to CP12). */
export const uiSoftkeyActions = {
  /** UI24, MO01: the first press opens the menu with the initial highlight; the QRS menu applies it at once. */
  openSoftkeyMenu: base.enqueueActions(({ context, event, enqueue }) => {
    const menu = menuOpenedBy(context, event.type);
    if (menu === undefined) {
      return;
    }
    enqueue.assign({
      ui: {
        ...context.ui,
        highlight: undefined,
        menu: undefined,
        list: undefined,
        softkeyMenu: menu,
      },
    });
    enqueue(startTimer("softkeyMenu", SOFTKEY_MENU_MS));
    if (menu.definition.appliesAtOnce) {
      enqueue.raise(applyOf(menu));
    }
  }),

  /** UI25, MO02, CP03, SY03: a further press of the same softkey moves the highlight one entry up. */
  stepSoftkeyMenu: base.enqueueActions(({ context, enqueue }) => {
    const { softkeyMenu } = context.ui;
    if (softkeyMenu === undefined) {
      return;
    }
    const stepped = stepUp(softkeyMenu);
    enqueue.assign(withMenu(context, stepped));
    enqueue(startTimer("softkeyMenu", SOFTKEY_MENU_MS));
    if (stepped.definition.appliesAtOnce) {
      enqueue.raise(applyOf(stepped));
    }
  }),

  /** UI26, MO04, CP04, SY04: a jog detent moves the highlight. */
  rotateSoftkeyMenu: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    const { softkeyMenu } = context.ui;
    if (softkeyMenu === undefined) {
      return;
    }
    const rotated = rotateHighlight(softkeyMenu, event.delta);
    enqueue.assign(withMenu(context, rotated));
    enqueue(startTimer("softkeyMenu", SOFTKEY_MENU_MS));
    if (rotated.definition.appliesAtOnce && rotated.index !== softkeyMenu.index) {
      enqueue.raise(applyOf(rotated));
    }
  }),

  /** UI27, CP05, CP06, SY05: the highlighted entry applies when the menu closes (not an entry in edit, not the QRS menu). */
  applySoftkeyMenu: base.enqueueActions(({ context, enqueue }) => {
    const { softkeyMenu } = context.ui;
    const entry = softkeyMenu === undefined ? undefined : highlightedEntry(softkeyMenu);
    if (softkeyMenu !== undefined && entry !== undefined) {
      if (!softkeyMenu.definition.appliesAtOnce && entry.edit === undefined) {
        enqueue.raise(applyOf(softkeyMenu));
      }
    }
  }),

  /** UI27, UI28 and the others: the menu is removed. */
  closeSoftkeyMenu: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withMenu(context, undefined));
    enqueue(stopTimer("softkeyMenu"));
  }),

  /** CP07: a jog press on the `Volume <n>` row starts editing it. */
  startSoftkeyNumberEdit: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.softkeyMenu !== undefined) {
      enqueue.assign(withMenu(context, startNumberEdit(context.ui.softkeyMenu)));
    }
    enqueue(startTimer("softkeyMenu", SOFTKEY_MENU_MS));
  }),

  /** CP08: a detent changes the number within its range. */
  stepSoftkeyNumberEdit: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "dial.rotate");
    if (context.ui.softkeyMenu !== undefined) {
      enqueue.assign(withMenu(context, stepNumberEdit(context.ui.softkeyMenu, event.delta)));
    }
    enqueue(startTimer("softkeyMenu", SOFTKEY_MENU_MS));
  }),

  /** CP09: the number is confirmed for the owning area (`softkeyMenu.number`). */
  confirmSoftkeyNumber: base.enqueueActions(({ context, enqueue }) => {
    const { softkeyMenu } = context.ui;
    const entry = softkeyMenu === undefined ? undefined : highlightedEntry(softkeyMenu);
    if (softkeyMenu?.editing !== undefined && entry !== undefined) {
      enqueue.raise({
        type: "softkeyMenu.number",
        menuId: softkeyMenu.definition.id,
        entryId: entry.id,
        value: softkeyMenu.editing,
      });
    }
  }),

  /** CP10: Back leaves editing; the old number stays. */
  leaveSoftkeyNumberEdit: base.enqueueActions(({ context, enqueue }) => {
    if (context.ui.softkeyMenu !== undefined) {
      enqueue.assign(withMenu(context, { ...context.ui.softkeyMenu, editing: undefined }));
    }
    enqueue(startTimer("softkeyMenu", SOFTKEY_MENU_MS));
  }),
};

/** The event that applies the highlighted entry of a menu. */
function applyOf(menu: OpenSoftkeyMenu): SoftkeyMenuApplyEvent {
  return {
    type: "softkeyMenu.apply",
    menuId: menu.definition.id,
    entryId: highlightedEntry(menu)?.id ?? "",
  };
}
