import { render } from "@solidjs/testing-library";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { NO_DISPLAYED_VALUES } from "../alarm/displayed-values.js";
import { alarmValuesOf } from "../menus/alarms-setup-menu.js";
import { monitorB8Menus } from "../menus/catalogue.js";
import { IDLE_MENU_SCENE } from "../menus/idle-scene.js";
import { pageOf } from "../menus/menu-pages.js";
import { liveMenu } from "../menus/menu-scene.js";
import { panelStep } from "../menus/panel-reducer.js";
import { MenuPanel } from "./MenuPanel.js";
import { controlBox } from "./panel-layout.js";

import type { DisplayedValues } from "../alarm/displayed-values.js";
import type {
  MenuDefinition,
  MenuLookup,
  MenuScene,
  PanelValues,
} from "../menus/menu-definition.js";
import type { PanelEvent } from "../menus/panel-events.js";
import type { PanelState } from "../menus/panel-state.js";

/** Draws the panels of the alarm menus for the component tests: a menu after a list of events, with the values of its owner and the displayed values. */

/** The displayed values of the example patient: HR 80, SpO2 97, PR 70, NIBP 120/80 (93), EtCO2 38, RR 16, T1 37.0. */
export const PATIENT: DisplayedValues = {
  hr: 80,
  pr: 70,
  spo2: 97,
  nibpSys: 120,
  nibpDia: 80,
  nibpMean: 93,
  etco2: 38,
  rr: 16,
  t1: 37,
};

/** What a test chooses about the panel it draws. */
export interface PanelOptions {
  readonly menu: string;
  readonly events?: readonly PanelEvent[];
  readonly settings?: MonitorB8SetupProfile;
  readonly scene?: Partial<MenuScene>;
  readonly displayed?: DisplayedValues;
  readonly focus?: string;
  readonly locale?: string;
}

function sceneWith(options: PanelOptions): MenuScene {
  return {
    ...IDLE_MENU_SCENE,
    settings: options.settings ?? monitorB8FactoryProfile,
    ...options.scene,
  };
}

/** A menu of the device; a test fails when it does not exist. */
export function menuNamed(id: string): MenuDefinition {
  const menu = monitorB8Menus(id);
  if (menu === undefined) {
    throw new Error(`No menu ${id}`);
  }
  return menu;
}

/** A lookup that knows one menu. */
function lookupOf(id: string, menu: MenuDefinition): MenuLookup {
  return (name) => (name === id ? menu : undefined);
}

/** The panel of a menu after a list of events, drawn with the values of its owner. */
export function renderPanel(options: PanelOptions): ReturnType<typeof render> {
  const scene = sceneWith(options);
  const menu: MenuDefinition = liveMenu(menuNamed(options.menu), scene);
  const values: PanelValues = {
    ...(menu.valuesOf?.(scene.settings, scene) ?? alarmValuesOf(scene.settings, scene)),
    displayed: options.displayed ?? NO_DISPLAYED_VALUES,
  };
  const env = { menus: lookupOf(options.menu, menu), values };
  let state: PanelState | undefined = panelStep(
    undefined,
    { type: "panel.open", menu: options.menu },
    env,
  ).state;
  for (const event of options.events ?? []) {
    state = panelStep(state, event, env).state;
  }
  if (state === undefined) {
    throw new Error("The panel is closed");
  }
  const shown = state;
  return render(() => (
    <svg>
      <MenuPanel
        menu={menu}
        state={shown}
        values={values}
        focus={options.focus}
        i18n={createTranslator({ locale: options.locale ?? "en", catalogues })}
      />
    </svg>
  ));
}

export type View = ReturnType<typeof render>;

export function all(root: Root, selector: string): readonly Element[] {
  return [...("container" in root ? root.container : root).querySelectorAll(selector)];
}

/** A rendered view, or an element inside one. */
export type Root = Element | View;

export function one(root: Root, selector: string): Element {
  const found = ("container" in root ? root.container : root).querySelector(selector);
  if (found === null) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return found;
}

export function control(view: View, id: string): Element {
  return one(view, `[data-testid='panel-control'][data-id='${id}']`);
}

/** The nth element of a list; a test fails when it has none. */
export function nth<TItem>(items: readonly TItem[], index: number): TItem {
  const item = items.at(index);
  if (item === undefined) {
    throw new Error(`No element ${String(index)}`);
  }
  return item;
}

export function rectOf(element: Element): readonly number[] {
  return ["x", "y", "width", "height"].map((name) => Number(element.getAttribute(name)));
}

/** The box of a control of the page of a menu, from the layout the panel draws. */
export function boxOf(menuId: string, tab: string, id: string, tabRows = 1): readonly number[] {
  const menu = liveMenu(menuNamed(menuId), IDLE_MENU_SCENE);
  const found = pageOf(menu, { submenu: undefined, tab }).controls.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No control ${id}`);
  }
  const box = controlBox(found, tabRows);
  return [box.left, box.top, box.width, box.height];
}
