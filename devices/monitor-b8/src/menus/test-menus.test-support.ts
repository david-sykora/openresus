import {
  buttonControl,
  checkboxControl,
  choiceControl,
  menuOf,
  radioControl,
  selectionControl,
  submenuOf,
  tabOf,
} from "./controls.js";

import type { ChoiceText, MenuDefinition, MenuLookup, PanelValues } from "./menu-definition.js";
import type { PanelEnvironment } from "./panel-result.js";

/** The seven choices of the test list: more than the five rows a list shows, so it scrolls (B8-SCR-086). */
export const LIST_CHOICES: readonly ChoiceText[] = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
].map((text): ChoiceText => ({ kind: "text", text }));

/** The four choices of the test spinners. */
export const STEP_CHOICES: readonly ChoiceText[] = ["1", "2", "3", "4"].map((text): ChoiceText => ({
  kind: "text",
  text,
}));

/** The two states of the test selection key. */
export const STATE_CHOICES: readonly ChoiceText[] = ["off", "on"].map((text): ChoiceText => ({
  kind: "text",
  text,
}));

/** The submenu that the test menu's `open` button opens. */
export const SUB_MENU: MenuDefinition = menuOf({
  id: "sub",
  titleKey: "device.monitorB8.menu.title.procedures",
  controls: [buttonControl("inner", { x: 72, row: 0 }, "device.monitorB8.menu.button.timers")],
});

/**
 * Values for the test menu: the index of a choice, 0 or 1 for a check box, the selected option of a
 * radio group, and the controls whose function runs.
 *
 * @param numbers - The values by control id (radio group id for a radio button).
 * @param active - The ids of the controls whose function runs.
 * @returns The values.
 */
export function valuesOf(
  numbers: Readonly<Record<string, number>> = {},
  active: readonly string[] = [],
): PanelValues {
  return { numbers: new Map(Object.entries(numbers)), active: new Set(active) };
}

/**
 * A menu with one control of every kind, an empty tab and a tab that shows the notice, to test the
 * engine (B8-SCR-071 to B8-SCR-087). The left column x 72 holds the list (row 0), the spinner
 * (row 1), the volume spinner (row 2) and the selection key (row 3); the right column x 372 the
 * check box (row 0), two radio buttons (rows 1 and 2), the button that opens the submenu (row 3), a
 * disabled button (row 4) and a button that shows the notice (row 5).
 *
 * @param values - What the controls show.
 * @returns The menu.
 */
export function testMenu(values: PanelValues = valuesOf()): MenuDefinition {
  return menuOf({
    id: "test",
    titleKey: "device.monitorB8.menu.title.monitorSetup",
    helpKey: "device.monitorB8.menu.button.service",
    valuesOf: () => values,
    tabs: [
      tabOf("controls", "device.monitorB8.menu.tab.setup", [
        choiceControl(
          "list",
          "list",
          { x: 72, row: 0 },
          "device.monitorB8.menu.button.colors",
          LIST_CHOICES,
        ),
        choiceControl(
          "spinner",
          "spinner",
          { x: 72, row: 1 },
          "device.monitorB8.menu.button.soundVolumes",
          STEP_CHOICES,
        ),
        choiceControl("volume", "volume", { x: 72, row: 2 }, undefined, STEP_CHOICES),
        selectionControl(
          "selection",
          { x: 72, row: 3 },
          "device.monitorB8.menu.button.standby",
          STATE_CHOICES,
          { kind: "notice" },
        ),
        checkboxControl("check", { x: 372, row: 0 }, "device.monitorB8.menu.button.service"),
        radioControl("radioA", { x: 372, row: 1 }, "device.monitorB8.menu.button.wedge", "mode", 0),
        radioControl(
          "radioB",
          { x: 372, row: 2 },
          "device.monitorB8.menu.button.timers",
          "mode",
          1,
        ),
        buttonControl("open", { x: 372, row: 3 }, "device.monitorB8.menu.button.stTrends", {
          outcome: { kind: "submenu", menu: "sub" },
        }),
        buttonControl("off", { x: 372, row: 4 }, "device.monitorB8.menu.button.wedge", {
          enabled: false,
        }),
        buttonControl("notice", { x: 372, row: 5 }, "device.monitorB8.menu.button.service", {
          chevron: false,
        }),
      ]),
      tabOf("other", "device.monitorB8.menu.tab.alarms", [
        buttonControl("second", { x: 72, row: 0 }, "device.monitorB8.menu.button.colors"),
      ]),
      tabOf("empty", "device.monitorB8.menu.tab.advanced"),
      tabOf("notice", "device.monitorB8.menu.tab.st", [], true),
    ],
  });
}

/** A menu with two rows of tabs and a button on its first page: the content stands 58 px lower (B8-SCR-070). */
export const TWO_ROW_MENU: MenuDefinition = menuOf({
  id: "two",
  titleKey: "device.monitorB8.menu.title.ecg",
  submenus: [
    submenuOf("first", "device.monitorB8.menu.tab.ecg", [
      tabOf("page", "device.monitorB8.menu.tab.setup", [
        buttonControl("only", { x: 72, row: 0 }, "device.monitorB8.menu.button.colors"),
      ]),
    ]),
    submenuOf("second", "device.monitorB8.menu.tab.spo2", [
      tabOf("page", "device.monitorB8.menu.tab.alarms"),
    ]),
  ],
});

/** A menu without tabs and without controls: its exit key takes the focus (the empty-page rule). */
export const BARE_MENU: MenuDefinition = menuOf({
  id: "bare",
  titleKey: "device.monitorB8.menu.title.procedures",
});

/**
 * The menus of a test: the test menu, its submenu and the bare menu.
 *
 * @param values - What the controls of the test menu show.
 * @returns The lookup.
 */
export function testMenus(values: PanelValues = valuesOf()): MenuLookup {
  const menus = [testMenu(values), SUB_MENU, BARE_MENU, TWO_ROW_MENU];
  return (id) => menus.find((menu) => menu.id === id);
}

/**
 * The environment of the reducer for the test menus.
 *
 * @param values - What the controls of the test menu show.
 * @returns The environment.
 */
export function testEnvironment(values: PanelValues = valuesOf()): PanelEnvironment {
  return { menus: testMenus(values), values };
}
