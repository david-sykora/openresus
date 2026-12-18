import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";

import { MENUS, monitorB8Menus } from "../menus/catalogue.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { pageOf } from "../menus/menu-pages.js";
import { panelStep } from "../menus/panel-reducer.js";
import {
  SUB_MENU,
  TWO_ROW_MENU,
  testMenu,
  testMenus,
  valuesOf,
} from "../menus/test-menus.test-support.js";
import { plainText } from "../plain-text.js";
import {
  cleanupDevices,
  pressAt,
  releaseAt,
  renderOnDevice,
  stubBrowser,
  touchAt,
} from "../view.test-support.js";
import { labelLines } from "./label-lines.js";
import { MenuPanel } from "./MenuPanel.js";
import { choiceLabel } from "./panel-control-support.js";
import {
  CONTROL_WIDTH,
  LABEL_GAP_PX,
  MARK_LABEL_GAP,
  MARK_LEFT,
  MARK_SIZE,
  PANEL_BOX,
  PERSON_ICON,
  TAB_LABEL_MARGIN_PX,
  TAB_ROW_ONE,
  TAB_ROW_TWO,
  buttonLabelWidth,
  controlBox,
  listValueWidth,
  rowTop,
  tabBox,
} from "./panel-layout.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";

import type {
  ButtonControl,
  CheckboxControl,
  ChoiceControl,
  ControlDefinition,
  MenuDefinition,
  PanelValues,
  RadioControl,
  SubmenuDefinition,
  TabDefinition,
} from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { TabRowBox } from "./panel-layout.js";

beforeEach(stubBrowser);
afterEach(() => {
  cleanup();
  cleanupDevices();
});

/** What a test chooses about the panel it draws. */
interface PanelOptions {
  readonly menu: MenuDefinition;
  readonly state?: Partial<PanelState>;
  readonly values?: PanelValues;
  readonly focus?: string;
  readonly locale?: string;
}

/** The state of a menu as it opens, with the changes of a test. */
function stateOf(menu: MenuDefinition, changes: Partial<PanelState> = {}): PanelState {
  const env = { menus: testMenus(), values: NO_VALUES };
  const opened = panelStep(
    undefined,
    { type: "panel.open", menu: menu.id },
    {
      menus: (id) => (id === menu.id ? menu : env.menus(id)),
      values: NO_VALUES,
    },
  ).state;
  if (opened === undefined) {
    throw new Error("The menu did not open");
  }
  return { ...opened, ...changes };
}

function renderPanel(options: PanelOptions): ReturnType<typeof render> {
  const i18n = createTranslator({ locale: options.locale ?? "en", catalogues });
  const state = stateOf(options.menu, options.state);
  return render(() => (
    <svg>
      <MenuPanel
        menu={options.menu}
        state={state}
        values={options.values ?? NO_VALUES}
        focus={options.focus}
        i18n={i18n}
      />
    </svg>
  ));
}

type View = ReturnType<typeof render>;

/** A rendered view, or an element inside one. */
type Root = Element | View;

function one(root: Root, selector: string): Element {
  const element = ("container" in root ? root.container : root).querySelector(selector);
  if (element === null) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return element;
}

function control(view: View, id: string): Element {
  return one(view, `[data-testid='panel-control'][data-id='${id}']`);
}

function attributes(element: Element, names: readonly string[]): readonly string[] {
  return names.map((name) => element.getAttribute(name) ?? "");
}

function rectOf(element: Element): readonly string[] {
  return attributes(element, ["x", "y", "width", "height"]);
}

function textsOf(element: Element, testId: string): readonly string[] {
  return [...element.querySelectorAll(`[data-testid='${testId}']`)].map((text) => text.textContent);
}

/** A menu of the device; a test fails when it does not exist. */
function menuNamed(id: string): MenuDefinition {
  const menu = monitorB8Menus(id);
  if (menu === undefined) {
    throw new Error(`No menu ${id}`);
  }
  return menu;
}

/** The nth element of a list; a test fails when it has none. */
function nth<TItem>(items: readonly TItem[], index: number): TItem {
  const item = items.at(index);
  if (item === undefined) {
    throw new Error(`No element ${String(index)}`);
  }
  return item;
}

const MONITOR_SETUP = menuNamed("monitorSetup");
const PROCEDURES = menuNamed("procedures");

describe("MonitorB8 menu panel frame", () => {
  it("B8-SCR-052 B8-SCR-068 the panel covers x 6..639, y 108..955 in panelFill; the title bar y 108..143 is panelTitleFill with the title at x 20 in white menuTitle and a 2 px panelLine at y 144..145", () => {
    const view = renderPanel({ menu: MONITOR_SETUP });
    const rects = [...view.container.querySelectorAll("[data-testid='menu-panel'] > rect")];
    expect(rects.map((rect) => [...rectOf(rect), rect.getAttribute("fill")])).toEqual(
      [
        ["6", "108", "634", "848", SCREEN_THEME.panelFill],
        ["6", "108", "634", "36", SCREEN_THEME.panelTitleFill],
        ["6", "144", "634", "2", SCREEN_THEME.panelLine],
        ["6", "872", "634", "2", SCREEN_THEME.panelLine],
      ].filter((entry) => entry.length > 0),
    );
    const title = one(view, "[data-testid='panel-title']");
    expect(title.textContent).toBe("Monitor Setup");
    expect(attributes(title, ["x", "y", "fill", "text-anchor"])).toEqual([
      "20",
      "133",
      SCREEN_THEME.menuText,
      "start",
    ]);
    expect(title.getAttribute("class")).toContain("menuTitle");
  });

  it("B8-SCR-069 the tabs are 158 px wide side by side from x 6 in y 147..201, the labels white, centred in up to two lines, the selected tab filled tabSelected and the others unfilled; a 2 px panelLine at y 202..203", () => {
    const view = renderPanel({ menu: MONITOR_SETUP });
    const tabs = [...view.container.querySelectorAll("[data-testid='panel-tab']")];
    expect(tabs.map((tab) => tab.getAttribute("data-selected"))).toEqual(["true", "false"]);
    const selected = one(nth(tabs, 0), "rect");
    expect(attributes(selected, ["x", "y", "width", "height", "fill"])).toEqual([
      "6",
      "147",
      "158",
      "55",
      SCREEN_THEME.tabSelected,
    ]);
    expect(tabs.at(1)?.querySelector("rect")).toBeNull();
    const labels = tabs.map((tab) =>
      [...tab.querySelectorAll("text")].map((text) => [
        text.textContent,
        text.getAttribute("x"),
        text.getAttribute("y"),
        text.getAttribute("fill"),
      ]),
    );
    expect(labels).toEqual([
      [
        ["Main", "85", "171", SCREEN_THEME.menuText],
        ["Setup", "85", "191", SCREEN_THEME.menuText],
      ],
      [
        ["Defaults", "243", "171", SCREEN_THEME.menuText],
        ["& Service", "243", "191", SCREEN_THEME.menuText],
      ],
    ]);
    const line = one(view, "[data-testid='tab-row'] > rect");
    expect(attributes(line, ["x", "y", "width", "height", "fill"])).toEqual([
      "6",
      "202",
      "634",
      "2",
      SCREEN_THEME.panelLine,
    ]);
  });

  it("B8-SCR-069 the other tab is the selected one when the state says so", () => {
    const view = renderPanel({ menu: MONITOR_SETUP, state: { tab: "defaultsService" } });
    const tabs = [...view.container.querySelectorAll("[data-testid='panel-tab']")];
    expect(tabs.map((tab) => tab.getAttribute("data-selected"))).toEqual(["false", "true"]);
    expect(rectOf(one(nth(tabs, 1), "rect"))).toEqual(["164", "147", "158", "55"]);
    expect(view.container.querySelectorAll("[data-testid='panel-control']")).toHaveLength(4);
  });

  it("B8-SCR-069 a 1 px panelLine separator of 35 px stands on the first column of a tab whose left neighbour and itself are unselected, centred in the row at y 157..191", () => {
    const alarms = menuNamed("alarmsSetup");
    const separators = (tab: string): readonly (readonly string[])[] =>
      [
        ...renderPanel({ menu: alarms, state: { tab } }).container.querySelectorAll(
          "[data-testid='tab-separator']",
        ),
      ].map((separator) => [...rectOf(separator), separator.getAttribute("fill") ?? ""]);
    const ids = alarms.tabs.map((entry) => entry.id);
    const line = SCREEN_THEME.panelLine;
    expect(separators(ids[0] ?? "")).toEqual([
      ["260", "157", "1", "35", line],
      ["386", "157", "1", "35", line],
      ["513", "157", "1", "35", line],
    ]);
    expect(separators(ids[2] ?? "")).toEqual([
      ["133", "157", "1", "35", line],
      ["513", "157", "1", "35", line],
    ]);
    expect(separators(ids[4] ?? "").map((separator) => separator[0])).toEqual([
      "133",
      "260",
      "386",
    ]);
  });

  it("B8-SCR-069 two tabs of which one is selected have no separator between them", () => {
    const view = renderPanel({ menu: MONITOR_SETUP });
    expect(view.container.querySelectorAll("[data-testid='tab-separator']")).toHaveLength(0);
  });

  it("B8-SCR-069 a menu without tabs has no tab row and its content starts at y 146: the first row top is y 238", () => {
    const view = renderPanel({ menu: PROCEDURES });
    expect(view.container.querySelectorAll("[data-testid='tab-row']")).toHaveLength(0);
    const body = one(control(view, "cardiacOutput"), "[data-testid='control-body']");
    expect(rectOf(body)).toEqual(["72", "238", "158", "58"]);
  });

  it("B8-SCR-070 a menu with submenu tabs and tabs draws the submenu tabs in y 147..201 with a line at y 202..203 and the tabs in an inset group x 20, y 222..280 with a 1 px panelLine outline and no line under it", () => {
    const view = renderPanel({ menu: TWO_ROW_MENU });
    const rows = [...view.container.querySelectorAll("[data-testid='tab-row']")];
    expect(rows.map((row) => row.getAttribute("data-level"))).toEqual(["submenu", "tab"]);
    expect(rows.map((row) => rectOf(one(row, `rect[fill='${SCREEN_THEME.tabSelected}']`)))).toEqual(
      [
        ["6", "147", "158", "55"],
        ["20", "222", "151", "59"],
      ],
    );
    const [first, group] = rows;
    expect(rectOf(one(nth(rows, 0), `rect[fill='${SCREEN_THEME.panelLine}']`))).toEqual([
      "6",
      "202",
      "634",
      "2",
    ]);
    const outline = one(nth(rows, 1), "rect[stroke]");
    expect(attributes(outline, ["x", "y", "width", "height", "stroke", "stroke-width"])).toEqual([
      "20.5",
      "222.5",
      "150",
      "58",
      SCREEN_THEME.panelLine,
      "1",
    ]);
    expect(first?.querySelectorAll("rect[stroke]")).toHaveLength(0);
    expect(group?.querySelectorAll(`rect[fill='${SCREEN_THEME.panelLine}']`)).toHaveLength(0);
    expect(rectOf(one(control(view, "only"), "[data-testid='control-body']"))).toEqual([
      "72",
      "303",
      "158",
      "58",
    ]);
  });

  it("B8-SCR-070 B8-SCR-069 the group of the ECG menu has four tabs of 121 px from x 20 to x 503, the selected one filled, separators on the first column of the 3rd and 4th tab at y 234..268 and the outline over the fill", () => {
    const view = renderPanel({ menu: menuNamed("ecg") });
    const row = nth([...view.container.querySelectorAll("[data-testid='tab-row']")], 1);
    expect(rectOf(one(row, `rect[fill='${SCREEN_THEME.tabSelected}']`))).toEqual([
      "20",
      "222",
      "121",
      "59",
    ]);
    expect(
      [...row.querySelectorAll("[data-testid='tab-separator']")].map((separator) =>
        rectOf(separator),
      ),
    ).toEqual([
      ["262", "234", "1", "35"],
      ["383", "234", "1", "35"],
    ]);
    expect(rectOf(one(row, "rect[stroke]"))).toEqual(["20.5", "222.5", "483", "58"]);
    const children = [...row.children].map(
      (child) => child.getAttribute("data-testid") ?? child.tagName,
    );
    expect(children.at(-1)).toBe("rect");
  });

  it("B8-ECG-050 B8-OPT-060 the ECG menu draws four submenu tabs and four tabs and the twelve controls of its Setup tab", () => {
    const view = renderPanel({ menu: menuNamed("ecg") });
    expect(
      [...view.container.querySelectorAll("[data-level='submenu'][data-testid='panel-tab']")].map(
        (tab) => tab.textContent,
      ),
    ).toEqual(["ECG", "ST", "QT", "Arrhythmia"]);
    expect(
      [...view.container.querySelectorAll("[data-level='tab'][data-testid='panel-tab']")].map(
        (tab) => [...tab.querySelectorAll("text")].map((line) => line.textContent).join(" "),
      ),
    ).toEqual(["Setup", "Advanced", "HR/PR Alarms", "PVC/SVC Alarms"]);
    expect(view.container.querySelectorAll("[data-testid='panel-control']")).toHaveLength(12);
  });

  it("OQ-1430 B8-ALM-160 the five tabs of Alarms Setup share the 634 px of the row: they are 126 or 127 px wide from x 6 to x 639, the labels wrap into at most two lines inside their tab", () => {
    const alarms = menuNamed("alarmsSetup");
    const view = renderPanel({ menu: alarms });
    const boxes = alarms.tabs.map((_tab, index) => tabBox(TAB_ROW_ONE, 5, index));
    expect(boxes.map((box) => [box.left, box.width])).toEqual([
      [6, 127],
      [133, 127],
      [260, 126],
      [386, 127],
      [513, 127],
    ]);
    expect(boxes.reduce((total, box) => total + box.width, 0)).toBe(634);
    const selected = one(view, "[data-selected='true'] rect");
    expect(rectOf(selected)).toEqual(["6", "147", "127", "55"]);
    for (const tab of view.container.querySelectorAll("[data-testid='panel-tab']")) {
      expect(tab.querySelectorAll("text").length).toBeLessThanOrEqual(2);
    }
  });
});

describe("MonitorB8 menu panel content grid", () => {
  it("B8-SCR-071 the row tops with a row of tabs are y 222, 300, 377, 455, 532, 610, 687, 765 and without tabs 238 + 77.5 r rounded: 238, 316, 393, 471, 548, 626, 703, 781; two rows of tabs put them 81 px lower: 303, 381, 458, 536, 613, 691, 768", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((row) => rowTop(row, 1))).toEqual([
      222, 300, 377, 455, 532, 610, 687, 765,
    ]);
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((row) => rowTop(row, 0))).toEqual([
      238, 316, 393, 471, 548, 626, 703, 781,
    ]);
    expect([0, 1, 2, 3, 4, 5, 6].map((row) => rowTop(row, 2))).toEqual([
      303, 381, 458, 536, 613, 691, 768,
    ]);
  });

  it("B8-SCR-071 B8-SCR-073 the controls are 158 x 58 px and the selection key 158 x 137 px, at the column x of their owner", () => {
    const menu = testMenu();
    const boxes = new Map(
      pageOf(menu, { submenu: undefined, tab: "controls" }).controls.map((entry) => [
        entry.id,
        controlBox(entry, 1),
      ]),
    );
    expect(boxes.get("list")).toMatchObject({ left: 72, top: 222, width: 158, height: 58 });
    expect(boxes.get("selection")).toMatchObject({ left: 72, top: 455, width: 158, height: 137 });
    expect(boxes.get("check")).toMatchObject({ left: 372, top: 222, width: 158, height: 58 });
    const view = renderPanel({ menu, values: valuesOf() });
    const selection = one(control(view, "selection"), "[data-testid='control-body']");
    expect(rectOf(selection)).toEqual(["72", "455", "158", "137"]);
  });

  it("B8-SCR-072 a field label is right-aligned 6 px left of its control in white field text, up to two lines 28 px apart centred on the control", () => {
    const view = renderPanel({ menu: testMenu() });
    const spinner = control(view, "spinner");
    const lines = [...spinner.querySelectorAll("[data-testid='field-label']")];
    expect(lines.map((line) => line.textContent)).toEqual(["Sound", "Volumes"]);
    for (const line of lines) {
      expect(attributes(line, ["x", "text-anchor", "fill"])).toEqual([
        "66",
        "end",
        SCREEN_THEME.menuText,
      ]);
      expect(line.getAttribute("class")).toContain("field");
    }
    expect(lines.map((line) => line.getAttribute("y"))).toEqual(["321", "349"]);
    const single = [...control(view, "list").querySelectorAll("[data-testid='field-label']")];
    expect(single.map((line) => [line.textContent, line.getAttribute("y")])).toEqual([
      ["Colors", "257"],
    ]);
    expect(control(view, "volume").querySelectorAll("[data-testid='field-label']")).toHaveLength(0);
  });

  it("B8-SCR-072 B8-OPT-021 the person icon stands left of Admit/ Discharge at x 335..355, in white", () => {
    const view = renderPanel({ menu: MONITOR_SETUP });
    const icon = one(control(view, "admitDischarge"), "[data-testid='control-icon']");
    expect(icon.getAttribute("fill")).toBe(SCREEN_THEME.menuText);
    expect(icon.getAttribute("transform")).toBe(
      `translate(${String(372 - PERSON_ICON.offset)} 239) scale(${String(PERSON_ICON.width / 16)} ${String(PERSON_ICON.height / 18)})`,
    );
    expect([372 - PERSON_ICON.offset, PERSON_ICON.width, PERSON_ICON.height]).toEqual([
      335, 21, 24,
    ]);
    expect(view.container.querySelectorAll("[data-testid='control-icon']")).toHaveLength(1);
  });
});

describe("MonitorB8 menu panel control looks", () => {
  it("B8-SCR-073 a button is buttonFill with its label white in the class button, in up to two lines 25 px apart centred on left + 70, and a chevron 7 x 12 px with its right edge 8 px from the button's right edge", () => {
    const view = renderPanel({ menu: MONITOR_SETUP });
    const button = control(view, "soundVolumes");
    expect(
      attributes(one(button, "[data-testid='control-body']"), [
        "x",
        "y",
        "width",
        "height",
        "fill",
      ]),
    ).toEqual(["72", "377", "158", "58", SCREEN_THEME.buttonFill]);
    const lines = [...button.querySelectorAll("[data-testid='control-label']")];
    expect(
      lines.map((line) => [
        line.textContent,
        line.getAttribute("x"),
        line.getAttribute("y"),
        line.getAttribute("fill"),
      ]),
    ).toEqual([
      ["Sound", "142", "400", SCREEN_THEME.menuText],
      ["Volumes", "142", "425", SCREEN_THEME.menuText],
    ]);
    expect(lines.every((line) => line.getAttribute("class")?.includes("button") === true)).toBe(
      true,
    );
    expect(one(button, "[data-testid='chevron']").getAttribute("points")).toBe(
      "215,400 222,406 215,412",
    );
  });

  it("B8-SCR-073 the label of a button without a chevron is centred on the button, and a one-line label has its capitals at +23", () => {
    const view = renderPanel({ menu: testMenu() });
    const notice = [...control(view, "notice").querySelectorAll("[data-testid='control-label']")];
    expect(notice.map((line) => line.getAttribute("x"))).toEqual(["451"]);
    const open = [...control(view, "open").querySelectorAll("[data-testid='control-label']")];
    expect(open.map((line) => line.getAttribute("x"))).toEqual(["442"]);
    expect(Number(nth(notice, 0).getAttribute("y")) - 12).toBe(rowTop(5, 1) + 23);
  });

  it("B8-SCR-073 a button that acts at once has no chevron", () => {
    const view = renderPanel({ menu: testMenu() });
    expect(control(view, "notice").querySelectorAll("[data-testid='chevron']")).toHaveLength(0);
    expect(control(view, "open").querySelectorAll("[data-testid='chevron']")).toHaveLength(1);
  });

  it("B8-SCR-073 a selection key is 137 px high with the label in the upper half, a 2 px white line at 70 px inset 15 px from both sides and the current state below it", () => {
    const view = renderPanel({ menu: testMenu(), values: valuesOf({ selection: 1 }) });
    const key = control(view, "selection");
    expect(rectOf(one(key, "[data-testid='selection-line']"))).toEqual(["87", "525", "128", "2"]);
    expect(one(key, "[data-testid='selection-line']").getAttribute("fill")).toBe(
      SCREEN_THEME.menuText,
    );
    expect(textsOf(key, "control-label")).toEqual(["Standby"]);
    expect(textsOf(key, "selection-state")).toEqual(["on"]);
    const label = one(key, "[data-testid='control-label']");
    const state = one(key, "[data-testid='selection-state']");
    expect(Number(label.getAttribute("y"))).toBeLessThan(525);
    expect(Number(state.getAttribute("y"))).toBeGreaterThan(527);
  });

  it("B8-SCR-073 OQ-1431 a drop-down list shows its value left-aligned at +8 in white and a down triangle 12 x 7 px with its right edge 20 px from the right edge of the field", () => {
    const view = renderPanel({ menu: testMenu(), values: valuesOf({ list: 2 }) });
    const list = control(view, "list");
    const value = one(list, "[data-testid='list-value']");
    expect(value.textContent).toBe("three");
    expect(attributes(value, ["x", "fill"])).toEqual(["80", SCREEN_THEME.menuText]);
    expect(one(list, "[data-testid='list-triangle']").getAttribute("points")).toBe(
      "198,247.5 210,247.5 204,254.5",
    );
    expect(attributes(one(list, "[data-testid='control-body']"), ["fill"])).toEqual([
      SCREEN_THEME.buttonFill,
    ]);
  });

  it("B8-SCR-073 an enabled spinner is filled buttonFill like a button without an outline, with a down triangle at the left, the value centred and an up triangle at the right, all white", () => {
    const view = renderPanel({ menu: testMenu(), values: valuesOf({ spinner: 1 }) });
    const spinner = control(view, "spinner");
    expect(
      attributes(one(spinner, "[data-testid='control-body']"), [
        "x",
        "y",
        "width",
        "height",
        "fill",
      ]),
    ).toEqual(["72", "300", "158", "58", SCREEN_THEME.buttonFill]);
    expect(spinner.querySelectorAll("rect[stroke]")).toHaveLength(0);
    expect(spinner.querySelectorAll("[data-testid='spinner-field']")).toHaveLength(0);
    expect(one(spinner, "[data-testid='spinner-down']").getAttribute("data-direction")).toBe(
      "down",
    );
    expect(one(spinner, "[data-testid='spinner-up']").getAttribute("data-direction")).toBe("up");
    expect(one(spinner, "[data-testid='spinner-down']").getAttribute("points")).toBe(
      "86,325.5 98,325.5 92,332.5",
    );
    expect(one(spinner, "[data-testid='spinner-up']").getAttribute("points")).toBe(
      "204,332.5 216,332.5 210,325.5",
    );
    for (const part of ["spinner-down", "spinner-up", "spinner-value"]) {
      expect(one(spinner, `[data-testid='${part}']`).getAttribute("fill")).toBe(
        SCREEN_THEME.menuText,
      );
    }
    const value = one(spinner, "[data-testid='spinner-value']");
    expect(value.textContent).toBe("2");
    expect(attributes(value, ["x", "text-anchor"])).toEqual(["151", "middle"]);
    expect(Number(value.getAttribute("y")) - 12).toBe(rowTop(1, 1) + 23);
  });

  it("B8-SCR-073 a volume spinner is a spinner with a small speaker at the left and a large speaker at the right instead of the triangles, white, the small one textDisabled at the minimum", () => {
    const view = renderPanel({ menu: testMenu(), values: valuesOf({ volume: 3 }) });
    const volume = control(view, "volume");
    expect(volume.querySelectorAll("[data-testid='speaker-small']")).toHaveLength(1);
    expect(volume.querySelectorAll("[data-testid='speaker-large']")).toHaveLength(1);
    expect(volume.querySelectorAll("[data-testid='spinner-down']")).toHaveLength(0);
    expect(textsOf(volume, "spinner-value")).toEqual(["4"]);
    expect(one(volume, "[data-testid='control-body']").getAttribute("fill")).toBe(
      SCREEN_THEME.buttonFill,
    );
    const colours = (values: PanelValues): readonly (string | null)[] => {
      const other = control(renderPanel({ menu: testMenu(), values }), "volume");
      return ["speaker-small", "speaker-large"].map((id) =>
        one(other, `[data-testid='${id}'] path`).getAttribute("fill"),
      );
    };
    expect(colours(valuesOf({ volume: 3 }))).toEqual([
      SCREEN_THEME.menuText,
      SCREEN_THEME.menuText,
    ]);
    expect(colours(valuesOf({ volume: 1 }))[0]).toBe(SCREEN_THEME.menuText);
    expect(colours(valuesOf({ volume: 0 }))).toEqual([
      SCREEN_THEME.textDisabled,
      SCREEN_THEME.menuText,
    ]);
    expect(colours(valuesOf())[0]).toBe(SCREEN_THEME.textDisabled);
  });

  it("B8-SCR-073 OQ-1431 a check box is a 14 x 14 px white-framed square at +8 inside a button with the label right of it and a tick when checked; a radio button is a 14 px white circle with a dot when selected", () => {
    const view = renderPanel({ menu: testMenu(), values: valuesOf({ check: 1, mode: 1 }) });
    const check = control(view, "check");
    expect(rectOf(one(check, "[data-testid='mark-checkbox'] rect"))).toEqual([
      "381",
      "245",
      "12",
      "12",
    ]);
    expect(check.querySelectorAll("[data-testid='mark-tick']")).toHaveLength(1);
    expect(textsOf(check, "control-label")).toEqual(["Service"]);
    expect(Number(one(check, "[data-testid='control-label']").getAttribute("x"))).toBe(
      372 + 8 + 14 + 8,
    );
    const radios = ["radioA", "radioB"].map((id) => control(view, id));
    expect(
      radios.map((radio) => radio.querySelectorAll("[data-testid='mark-dot']").length),
    ).toEqual([0, 1]);
    expect(
      attributes(one(nth(radios, 0), "[data-testid='mark-radio'] circle"), ["r", "stroke"]),
    ).toEqual(["6", SCREEN_THEME.menuText]);
    const unchecked = renderPanel({ menu: testMenu(), values: valuesOf() });
    expect(control(unchecked, "check").querySelectorAll("[data-testid='mark-tick']")).toHaveLength(
      0,
    );
  });

  it("B8-SCR-073 the label of a check box that has an explicit break is drawn in two lines 25 px apart, left-aligned after the mark with its block centred on the button", () => {
    const menu = menuNamed("spo2");
    const view = renderPanel({ menu });
    const check = control(view, "showPulseRate");
    const lines = [...check.querySelectorAll("[data-testid='control-label']")];
    expect(lines.map((line) => line.textContent)).toEqual(["Show", "Pulse Rate"]);
    const top = Number(one(check, "[data-testid='control-body']").getAttribute("y"));
    expect(lines.map((line) => Number(line.getAttribute("y")) - 12 - top)).toEqual([11, 36]);
    expect(lines.map((line) => line.getAttribute("text-anchor"))).toEqual(["start", "start"]);
    const left = Number(one(check, "[data-testid='control-body']").getAttribute("x"));
    expect(lines.map((line) => Number(line.getAttribute("x")) - left)).toEqual([30, 30]);
  });

  it("B8-SCR-074 a control whose function runs is filled buttonActive, and only that one", () => {
    const view = renderPanel({ menu: testMenu(), values: valuesOf({}, ["notice", "selection"]) });
    const fills = (id: string): string =>
      one(control(view, id), "[data-testid='control-body']").getAttribute("fill") ?? "";
    expect([fills("notice"), fills("selection"), fills("open")]).toEqual([
      SCREEN_THEME.buttonActive,
      SCREEN_THEME.buttonActive,
      SCREEN_THEME.buttonFill,
    ]);
    expect(control(view, "notice").getAttribute("data-active")).toBe("true");
  });

  it("B8-SCR-075 a disabled control has no fill and a 1 px buttonFill outline, and its label and chevron are textDisabled", () => {
    const view = renderPanel({ menu: PROCEDURES });
    const wedge = control(view, "wedge");
    expect(wedge.getAttribute("data-enabled")).toBe("false");
    expect(wedge.querySelectorAll("[data-testid='control-body']")).toHaveLength(0);
    const outline = one(wedge, "rect");
    expect(attributes(outline, ["fill", "stroke", "stroke-width"])).toEqual([
      "none",
      SCREEN_THEME.buttonFill,
      "1",
    ]);
    expect(attributes(one(wedge, "[data-testid='control-label']"), ["fill"])).toEqual([
      SCREEN_THEME.textDisabled,
    ]);
    expect(attributes(one(wedge, "[data-testid='chevron']"), ["stroke"])).toEqual([
      SCREEN_THEME.textDisabled,
    ]);
    expect(control(view, "cardiacOutput").getAttribute("data-enabled")).toBe("true");
  });

  it("B8-SCR-075 a disabled button of the engine's test menu is drawn the same way", () => {
    const view = renderPanel({ menu: testMenu() });
    expect(control(view, "off").querySelectorAll("[data-testid='control-body']")).toHaveLength(0);
  });

  it("B8-SCR-085 a spinner in the edit state is filled editFill and its value and triangles are in editText", () => {
    const view = renderPanel({
      menu: testMenu(),
      state: { mode: "edit", control: "spinner" },
      values: valuesOf({ spinner: 2 }),
    });
    const spinner = control(view, "spinner");
    expect(one(spinner, "[data-testid='spinner-field']").getAttribute("fill")).toBe(
      SCREEN_THEME.editFill,
    );
    expect(one(spinner, "[data-testid='spinner-value']").getAttribute("fill")).toBe(
      SCREEN_THEME.editText,
    );
    expect(one(spinner, "[data-testid='spinner-up']").getAttribute("fill")).toBe(
      SCREEN_THEME.editText,
    );
    const other = renderPanel({ menu: testMenu(), state: { mode: "edit", control: "volume" } });
    expect(
      one(control(other, "spinner"), "[data-testid='control-body']").getAttribute("fill"),
    ).toBe(SCREEN_THEME.buttonFill);
    expect(
      control(other, "spinner").querySelectorAll("[data-testid='spinner-field']"),
    ).toHaveLength(0);
    expect(
      one(control(other, "volume"), "[data-testid='spinner-field']").getAttribute("fill"),
    ).toBe(SCREEN_THEME.editFill);
  });
});

describe("MonitorB8 menu panel open list", () => {
  it("B8-SCR-086 an open list appears directly below the field, as wide, with rows of 58 px in listText #6E7FA6 on listFill, five visible, the highlighted row in listSelected with white text; the field turns listFill, blank, with a 45 px arrow box tabSelected and no focus outline", () => {
    const view = renderPanel({
      menu: testMenu(),
      state: { mode: "list", control: "list", highlight: 1, scroll: 0 },
      values: valuesOf({ list: 1 }),
    });
    const list = one(view, "[data-testid='panel-list']");
    expect(list.getAttribute("data-rows")).toBe("5");
    const rows = [...list.querySelectorAll("[data-testid='list-row']")];
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => rectOf(one(row, "rect")).slice(1))).toEqual([
      ["280", "114", "58"],
      ["338", "114", "58"],
      ["396", "114", "58"],
      ["454", "114", "58"],
      ["512", "114", "58"],
    ]);
    expect(rows.map((row) => row.querySelector("rect")?.getAttribute("fill"))).toEqual([
      SCREEN_THEME.listFill,
      SCREEN_THEME.listSelected,
      SCREEN_THEME.listFill,
      SCREEN_THEME.listFill,
      SCREEN_THEME.listFill,
    ]);
    expect(rows.map((row) => row.querySelector("text")?.getAttribute("fill"))).toEqual([
      SCREEN_THEME.listText,
      SCREEN_THEME.menuText,
      SCREEN_THEME.listText,
      SCREEN_THEME.listText,
      SCREEN_THEME.listText,
    ]);
    expect(rows.map((row) => row.querySelector("text")?.textContent)).toEqual([
      "one",
      "two",
      "three",
      "four",
      "five",
    ]);
    expect(rows.every((row) => row.querySelector("text")?.getAttribute("x") === "84")).toBe(true);
    expect(
      rows.every(
        (row) => row.querySelector("text")?.getAttribute("class")?.includes("list") === true,
      ),
    ).toBe(true);
    expect(SCREEN_THEME.listText).toBe("#6E7FA6");
    const field = control(view, "list");
    expect(
      attributes(one(field, "[data-testid='list-arrow-box']"), [
        "x",
        "y",
        "width",
        "height",
        "fill",
      ]),
    ).toEqual(["185", "222", "45", "58", SCREEN_THEME.tabSelected]);
    expect(field.querySelectorAll("[data-testid='list-value']")).toHaveLength(0);
    expect([...field.querySelectorAll("rect")].map((rect) => rect.getAttribute("fill"))).toContain(
      SCREEN_THEME.listFill,
    );
    expect(field.querySelectorAll("text")).toHaveLength(1);
  });

  it("B8-SCR-086 the focus outline of the field is not drawn while its list is open and returns when the list is closed", () => {
    const open = renderPanel({
      menu: testMenu(),
      state: { mode: "list", control: "list", highlight: 0, scroll: 0 },
      focus: "panel.control.list",
    });
    expect(open.container.querySelectorAll("[data-testid='focus-outline']")).toHaveLength(0);
    expect(control(open, "list").getAttribute("data-focused")).toBe("true");
    const closed = renderPanel({ menu: testMenu(), focus: "panel.control.list" });
    expect(closed.container.querySelectorAll("[data-testid='focus-outline']")).toHaveLength(1);
    const other = renderPanel({
      menu: testMenu(),
      state: { mode: "list", control: "list", highlight: 0, scroll: 0 },
      focus: "panel.control.spinner",
    });
    expect(other.container.querySelectorAll("[data-testid='focus-outline']")).toHaveLength(1);
  });

  it("B8-SCR-086 OQ-1431 a list of more than five values has a 44 px scroll bar at the right: a listTrack track, two 44 x 44 px buttonFill arrow buttons with white triangles and a buttonFill thumb with three 1 px listFill grips; the rows are 114 px wide", () => {
    const view = renderPanel({
      menu: testMenu(),
      state: { mode: "list", control: "list", highlight: 6, scroll: 2 },
      values: valuesOf({ list: 6 }),
    });
    const bar = one(view, "[data-testid='scroll-bar']");
    expect(attributes(one(bar, "rect"), ["x", "y", "width", "height", "fill"])).toEqual([
      "186",
      "280",
      "44",
      "290",
      SCREEN_THEME.listTrack,
    ]);
    expect(rectOf(one(bar, "[data-testid='scroll-arrow-up']"))).toEqual(["186", "280", "44", "44"]);
    expect(rectOf(one(bar, "[data-testid='scroll-arrow-down']"))).toEqual([
      "186",
      "526",
      "44",
      "44",
    ]);
    for (const direction of ["up", "down"]) {
      expect(one(bar, `[data-testid='scroll-arrow-${direction}']`).getAttribute("fill")).toBe(
        SCREEN_THEME.buttonFill,
      );
    }
    const triangles = [...bar.querySelectorAll("polygon")];
    expect(triangles.map((triangle) => triangle.getAttribute("fill"))).toEqual([
      SCREEN_THEME.menuText,
      SCREEN_THEME.menuText,
    ]);
    expect(triangles.map((triangle) => triangle.getAttribute("points"))).toEqual([
      "202,305.5 214,305.5 208,298.5",
      "202,544.5 214,544.5 208,551.5",
    ]);
    const thumb = one(bar, "[data-testid='scroll-thumb']");
    expect(attributes(thumb, ["x", "width", "fill"])).toEqual([
      "186",
      "44",
      SCREEN_THEME.buttonFill,
    ]);
    const top = Number(thumb.getAttribute("y"));
    const height = Number(thumb.getAttribute("height"));
    expect(top).toBeGreaterThanOrEqual(324);
    expect(top + height).toBeLessThanOrEqual(526);
    const grips = [...bar.querySelectorAll("[data-testid='scroll-grip']")];
    expect(
      grips.map((grip) => [
        grip.getAttribute("x"),
        grip.getAttribute("width"),
        grip.getAttribute("height"),
        grip.getAttribute("fill"),
      ]),
    ).toEqual([
      ["198", "20", "1", SCREEN_THEME.listFill],
      ["198", "20", "1", SCREEN_THEME.listFill],
      ["198", "20", "1", SCREEN_THEME.listFill],
    ]);
    const first = Number(nth(grips, 0).getAttribute("y"));
    expect(grips.map((grip) => Number(grip.getAttribute("y")) - first)).toEqual([0, 4, 8]);
    expect(first - top).toBe(Math.floor((height - 9) / 2));
    const rows = [...view.container.querySelectorAll("[data-testid='list-row']")];
    expect(rows.map((row) => row.querySelector("rect")?.getAttribute("width"))).toEqual([
      "114",
      "114",
      "114",
      "114",
      "114",
    ]);
    expect(rows.map((row) => row.querySelector("text")?.textContent)).toEqual([
      "three",
      "four",
      "five",
      "six",
      "seven",
    ]);
    expect(rows.at(4)?.getAttribute("data-selected")).toBe("true");
  });

  it("B8-SCR-086 a list of up to five values has no scroll bar and its rows are as wide as the field; its height follows the number of values", () => {
    const menu = testMenu();
    const view = renderPanel({
      menu,
      state: { mode: "list", control: "spinner", highlight: 0, scroll: 0 },
    });
    expect(view.container.querySelectorAll("[data-testid='panel-list']")).toHaveLength(0);
    const short: MenuDefinition = {
      ...menu,
      tabs: menu.tabs.map((tab) => ({
        ...tab,
        controls: tab.controls.map((entry) =>
          entry.id === "list" && entry.kind === "list"
            ? { ...entry, choices: entry.choices.slice(0, 3) }
            : entry,
        ),
      })),
    };
    const small = renderPanel({
      menu: short,
      state: { mode: "list", control: "list", highlight: 0, scroll: 0 },
    });
    expect(small.container.querySelectorAll("[data-testid='scroll-bar']")).toHaveLength(0);
    const rows = [...small.container.querySelectorAll("[data-testid='list-row']")];
    expect(rows.map((row) => row.querySelector("rect")?.getAttribute("width"))).toEqual([
      "158",
      "158",
      "158",
    ]);
  });
});

describe("MonitorB8 menu panel footer and focus", () => {
  it("B8-SCR-076 the footer has a 2 px panelLine at y 872..873, an empty help text area x 20..450, y 880..950, and the exit key x 467..624, y 885..945 with Close", () => {
    const view = renderPanel({ menu: MONITOR_SETUP });
    expect(one(view, "[data-testid='help-area']").getAttribute("data-empty")).toBe("true");
    expect(one(view, "[data-testid='help-area']").querySelectorAll("text")).toHaveLength(0);
    const exit = one(view, "[data-testid='panel-exit']");
    expect(exit.getAttribute("data-exit")).toBe("close");
    expect(attributes(one(exit, "rect"), ["x", "y", "width", "height", "fill"])).toEqual([
      "467",
      "885",
      "158",
      "61",
      SCREEN_THEME.buttonFill,
    ]);
    expect(textsOf(exit, "nothing")).toEqual([]);
    expect([...exit.querySelectorAll("text")].map((text) => text.textContent)).toEqual(["Close"]);
    expect(exit.querySelectorAll("[data-testid='chevron']")).toHaveLength(0);
  });

  it("B8-SCR-076 B8-SCR-077 in a submenu the exit key reads Previous Menu", () => {
    const parent = stateOf(testMenu());
    const view = renderPanel({ menu: SUB_MENU, state: { parent, openedBy: "open" } });
    expect(one(view, "[data-testid='panel-exit']").getAttribute("data-exit")).toBe("previousMenu");
    expect(one(view, "[data-testid='panel-exit']").textContent).toBe("Previous Menu");
  });

  it("B8-SCR-076 OQ-1061 OQ-1431 a menu with a help text shows it white in the class field at x 20 in the help area", () => {
    const view = renderPanel({ menu: testMenu() });
    const help = one(view, "[data-testid='help-area']");
    expect(help.getAttribute("data-empty")).toBe("false");
    const text = one(help, "text");
    expect(text.textContent).toBe("Service");
    expect(attributes(text, ["x", "fill"])).toEqual(["20", SCREEN_THEME.menuText]);
    expect(text.getAttribute("class")).toContain("field");
  });

  it("B8-SCR-079 the focused control, tab or exit key has a 3 px focus outline on its outer edge, and only one element has it", () => {
    const expected: readonly (readonly [string, readonly string[]])[] = [
      ["panel.control.list", ["73.5", "223.5", "155", "55"]],
      ["panel.tab.controls", ["7.5", "148.5", "155", "52"]],
      ["panel.exit", ["468.5", "886.5", "155", "58"]],
    ];
    for (const [focus, rect] of expected) {
      const view = renderPanel({ menu: testMenu(), focus });
      const outlines = view.container.querySelectorAll("[data-testid='focus-outline']");
      expect(outlines).toHaveLength(1);
      const outline = outlines.item(0);
      expect(rectOf(outline)).toEqual(rect);
      expect(attributes(outline, ["stroke", "stroke-width", "fill"])).toEqual([
        SCREEN_THEME.focus,
        "3",
        "none",
      ]);
    }
    expect(
      renderPanel({ menu: testMenu() }).container.querySelectorAll("[data-testid='focus-outline']"),
    ).toHaveLength(0);
  });

  it("B8-SCR-079 B8-SCR-081 opening Monitor Setup by touch draws the focus outline on Screen Setup, and the knob moves it", () => {
    const device = renderOnDevice();
    touchAt(device, 268, 988);
    const outlines = device.view.container.querySelectorAll("[data-testid='focus-outline']");
    expect(outlines).toHaveLength(1);
    expect(control(device.view, "screenSetup").nextElementSibling).toBe(outlines.item(0));
    device.runtime.send({ type: "knob.rotate", delta: 1 });
    expect(control(device.view, "colors").nextElementSibling).toBe(
      device.view.container.querySelector("[data-testid='focus-outline']"),
    );
  });
});

/** A row of tabs with its geometry and the labels of its tabs. */
interface TabRowLabels {
  readonly row: TabRowBox;
  readonly tabs: readonly (SubmenuDefinition | TabDefinition)[];
}

/** A button label may be as wide as its button minus the margin of the chevron, or the 8 px edge inset when it has none (B8-SCR-073). */
function labelWidthOf(entry: ButtonControl): number {
  return buttonLabelWidth(entry.size?.width ?? CONTROL_WIDTH, entry.chevron);
}

/** The lines of a text fit a width: at most two lines, none wider than `room` px, in the class of the labels. */
function expectLinesFit(
  lines: readonly string[],
  typeClass: "button" | "field",
  room: number,
  place: string,
): void {
  expect(lines.length, place).toBeLessThanOrEqual(2);
  for (const line of lines) {
    expect(textWidthPx(line, typeClass), `${place} ${line}`).toBeLessThanOrEqual(room);
  }
}

/** A button label fits inside its button (B8-SCR-073). */
function expectButtonFits(place: string, translator: Translator, entry: ButtonControl): void {
  if (entry.labelKey !== undefined) {
    const room = labelWidthOf(entry);
    expectLinesFit(
      labelLines(plainText(translator, entry.labelKey), "button", room),
      "button",
      room,
      place,
    );
  }
}

/** A check-box or radio label fits right of the mark in at most two lines (B8-SCR-073, B8-ALM-169). */
function expectCheckboxFits(
  place: string,
  translator: Translator,
  entry: CheckboxControl | RadioControl,
): void {
  if (entry.labelKey !== undefined) {
    const room =
      (entry.size?.width ?? CONTROL_WIDTH) - (MARK_LEFT + MARK_SIZE + MARK_LABEL_GAP) - MARK_LEFT;
    expectLinesFit(plainText(translator, entry.labelKey).split("\n"), "button", room, place);
  }
}

/** The values of a list fit left of its triangle, in at most two lines (B8-SCR-073, OQ-1373). */
function expectValuesFit(place: string, translator: Translator, entry: ChoiceControl): void {
  const room = listValueWidth(entry.size?.width ?? CONTROL_WIDTH);
  for (const choice of entry.choices) {
    expectLinesFit(
      labelLines(choiceLabel(translator, choice), "button", room),
      "button",
      room,
      place,
    );
  }
}

/** A field label fits between the panel edge and its control (B8-SCR-072). */
function expectFieldLabelFits(place: string, translator: Translator, entry: ChoiceControl): void {
  if (entry.labelKey !== undefined) {
    const room = entry.x - LABEL_GAP_PX - PANEL_BOX.left;
    expectLinesFit(plainText(translator, entry.labelKey).split("\n"), "field", room, place);
  }
}

/** The labels of a list, spinner or volume spinner fit: its values and its field label. */
function expectChoiceFits(place: string, translator: Translator, entry: ChoiceControl): void {
  if (entry.kind === "list") {
    expectValuesFit(place, translator, entry);
  }
  expectFieldLabelFits(place, translator, entry);
}

/** The labels of a control fit their places. */
function expectLabelsFit(locale: string, translator: Translator, entry: ControlDefinition): void {
  const place = `${locale} ${entry.id}`;
  if (entry.kind === "button") {
    expectButtonFits(place, translator, entry);
  }
  if (entry.kind === "checkbox" || entry.kind === "radio") {
    expectCheckboxFits(place, translator, entry);
  }
  if (entry.kind === "list" || entry.kind === "spinner" || entry.kind === "volume") {
    expectChoiceFits(place, translator, entry);
  }
}

describe("MonitorB8 menu panel on the screen", () => {
  it("B8-SCR-052 B8-SCR-033 B8-SCR-009 OQ-1431 an open panel covers lower slots 1 and 2 and narrows the waveform area: the grid lines under it are not drawn and the sweep canvases start at x 642", () => {
    const device = renderOnDevice();
    const ids = (): readonly (string | null)[] =>
      device.view
        .queryAllByTestId(/^separator-[hv]\d$/u)
        .map((line) => line.getAttribute("data-testid"));
    expect(ids()).toHaveLength(8);
    touchAt(device, 268, 988);
    // V2 and V4 stand under the panel and H4 starts at x 642.
    expect(ids()).toEqual([
      "separator-h1",
      "separator-h2",
      "separator-h3",
      "separator-h4",
      "separator-v1",
      "separator-v3",
    ]);
    expect(device.view.getByTestId("separator-h4").getAttribute("x")).toBe("642");
    expect(device.view.getAllByTestId("menu-panel")).toHaveLength(1);
    touchAt(device, 545, 915);
    expect(device.view.queryAllByTestId("menu-panel")).toHaveLength(0);
    expect(ids()).toHaveLength(8);
    expect(device.view.getByTestId("separator-h4").getAttribute("x")).toBe("6");
  });

  it("B8-SCR-080 a touch on a button of the panel moves the focus at the press and shows the notice at the release", () => {
    const device = renderOnDevice();
    touchAt(device, 268, 988);
    pressAt(device, 151, 329);
    expect(device.runtime.snapshot().context.focus).toBe("panel.control.colors");
    expect(device.view.queryAllByTestId("message-box")).toHaveLength(0);
    releaseAt(device, 151, 329);
    expect(device.view.getAllByTestId("message-box")).toHaveLength(1);
    expect(device.view.getByTestId("menu-panel").getAttribute("data-menu")).toBe("monitorSetup");
  });

  it("B8-SCR-052 B8-SCR-069 B8-SCR-070 B8-SCR-072 B8-SCR-073 every tab, button, field label and exit label of every menu and every language fits: tab labels in at most two lines inside their tab, button labels in at most two lines inside their button, field labels between the panel edge and their control", () => {
    for (const locale of Object.keys(catalogues)) {
      const translator = createTranslator({ locale, catalogues });
      for (const menu of MENUS) {
        const rows: readonly TabRowLabels[] =
          menu.submenus.length > 0
            ? [
                { row: TAB_ROW_ONE, tabs: menu.submenus },
                ...menu.submenus.map((submenu): TabRowLabels => ({
                  row: TAB_ROW_TWO,
                  tabs: submenu.tabs,
                })),
              ]
            : [{ row: TAB_ROW_ONE, tabs: menu.tabs }];
        for (const { row, tabs } of rows) {
          tabs.forEach((tab, index) => {
            const width = tabBox(row, tabs.length, index).width - 2 * TAB_LABEL_MARGIN_PX;
            const lines = labelLines(plainText(translator, tab.labelKey), "tab", width);
            expect(lines.length, `${locale} ${menu.id} ${tab.id}`).toBeLessThanOrEqual(2);
            for (const line of lines) {
              expect(
                textWidthPx(line, "tab"),
                `${locale} ${menu.id} ${tab.id}`,
              ).toBeLessThanOrEqual(width);
            }
          });
        }
        const controls = [
          ...menu.controls,
          ...menu.tabs.flatMap((tab) => tab.controls),
          ...menu.submenus.flatMap((submenu) => submenu.tabs.flatMap((tab) => tab.controls)),
        ];
        for (const entry of controls) {
          expectLabelsFit(locale, translator, entry);
        }
      }
      for (const key of ["close", "previousMenu"] as const) {
        const text = plainText(translator, `device.monitorB8.menu.exit.${key}`);
        for (const line of text.split("\n")) {
          expect(textWidthPx(line, "button")).toBeLessThanOrEqual(158 - 8);
        }
      }
    }
  });
});
