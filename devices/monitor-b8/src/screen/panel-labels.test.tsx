import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { MENUS } from "../menus/catalogue.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { pageOf, tabRowCount } from "../menus/menu-pages.js";
import { panelStep } from "../menus/panel-reducer.js";
import { MenuPanel } from "./MenuPanel.js";
import { CONTROL_HEIGHT, controlBox, rowTop } from "./panel-layout.js";

import type { ControlDefinition, MenuDefinition, MenuLookup } from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";

afterEach(cleanup);

/** One page of a menu: the submenu tab and the tab that select it. */
interface PageSelection {
  readonly menu: MenuDefinition;
  readonly submenu: string | undefined;
  readonly tab: string | undefined;
}

/** Every page of every menu of the device. */
function allPages(): readonly PageSelection[] {
  return MENUS.flatMap((menu): readonly PageSelection[] => {
    if (menu.submenus.length === 0) {
      return menu.tabs.length === 0
        ? [{ menu, submenu: undefined, tab: undefined }]
        : menu.tabs.map((tab) => ({ menu, submenu: undefined, tab: tab.id }));
    }
    return menu.submenus.flatMap((submenu) =>
      submenu.tabs.map((tab) => ({ menu, submenu: submenu.id, tab: tab.id })),
    );
  });
}

/** The state of a menu that shows a page. */
function stateOf(page: PageSelection): PanelState {
  const lookup: MenuLookup = (id) => (id === page.menu.id ? page.menu : undefined);
  const opened = panelStep(
    undefined,
    { type: "panel.open", menu: page.menu.id },
    { menus: lookup, values: NO_VALUES },
  ).state;
  if (opened === undefined) {
    throw new Error("The menu did not open");
  }
  return { ...opened, submenu: page.submenu, tab: page.tab };
}

function renderPage(page: PageSelection, locale: string): HTMLElement {
  // One translator per render: a prop written as `i18n={createTranslator(...)}` would build a new one on every read.
  const i18n = createTranslator({ locale, catalogues });
  return render(() => (
    <svg>
      <MenuPanel
        menu={page.menu}
        state={stateOf(page)}
        values={NO_VALUES}
        focus={undefined}
        i18n={i18n}
      />
    </svg>
  )).container;
}

/** The controls of a page that stand on the grid: 158 x 58 px, no size of their own. */
function gridControls(page: PageSelection): readonly ControlDefinition[] {
  return pageOf(page.menu, { submenu: page.submenu, tab: page.tab }).controls.filter(
    (control) => control.size === undefined,
  );
}

/** The capital tops of the lines drawn with a test id inside a control, relative to the top of the control. */
function capTops(
  root: HTMLElement,
  control: ControlDefinition,
  testId: string,
  top: number,
): readonly number[] {
  const element = root.querySelector(
    `[data-testid='panel-control'][data-id='${control.id}'][data-kind='${control.kind}']`,
  );
  return [...(element?.querySelectorAll(`[data-testid='${testId}']`) ?? [])].map(
    (line) => Number(line.getAttribute("y")) - 12 - top,
  );
}

describe("MonitorB8 menu panel label geometry on every page", () => {
  it("B8-SCR-072 on every page of every menu and language a two-line field label has its capitals at the control top +9 and +37 and a one-line label at +23 (a selection key: at the top 58 px of the key)", () => {
    let checked = 0;
    for (const locale of Object.keys(catalogues)) {
      for (const page of allPages()) {
        const root = renderPage(page, locale);
        const tabRows = tabRowCount(pageOf(page.menu, { submenu: page.submenu, tab: page.tab }));
        for (const control of gridControls(page)) {
          const box = controlBox(control, tabRows);
          const tops = capTops(root, control, "field-label", box.top);
          if (tops.length > 0) {
            const labelHeight = control.kind === "selection" ? CONTROL_HEIGHT : box.height;
            const first = Math.round((labelHeight - (28 * (tops.length - 1) + 12)) / 2);
            expect(tops, `${locale} ${page.menu.id} ${control.id}`).toEqual(
              tops.length === 2 ? [first, first + 28] : [first],
            );
            if (labelHeight === 58) {
              expect(tops[0]).toBe(tops.length === 2 ? 9 : 23);
            }
            checked += 1;
          }
        }
        cleanup();
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("B8-SCR-073 on every page of every menu and language a two-line button label has its capitals at the control top +11 and +36 and a one-line label at +23; a check-box label the same", () => {
    let checked = 0;
    for (const locale of Object.keys(catalogues)) {
      for (const page of allPages()) {
        const root = renderPage(page, locale);
        const tabRows = tabRowCount(pageOf(page.menu, { submenu: page.submenu, tab: page.tab }));
        for (const control of gridControls(page)) {
          if (control.kind !== "button" && control.kind !== "checkbox") {
            continue;
          }
          const top = controlBox(control, tabRows).top;
          const tops = capTops(root, control, "control-label", top);
          if (tops.length > 0) {
            expect(tops, `${locale} ${page.menu.id} ${control.id}`).toEqual(
              tops.length === 2 ? [11, 36] : [23],
            );
            checked += 1;
          }
        }
        cleanup();
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("B8-SCR-073 OQ-1373 the value of every drop-down list stays left of its triangle: one line at +23, or two lines at +11 and +36 where it is wider than 112 px, and the English value Critical Alarm On breaks", () => {
    let wrapped = 0;
    for (const locale of Object.keys(catalogues)) {
      for (const page of allPages()) {
        const root = renderPage(page, locale);
        const tabRows = tabRowCount(pageOf(page.menu, { submenu: page.submenu, tab: page.tab }));
        for (const control of gridControls(page).filter((entry) => entry.kind === "list")) {
          const top = controlBox(control, tabRows).top;
          const tops = capTops(root, control, "list-value", top);
          expect(tops.length, `${locale} ${page.menu.id} ${control.id}`).toBeLessThanOrEqual(2);
          if (tops.length > 0) {
            expect(tops, `${locale} ${page.menu.id} ${control.id}`).toEqual(
              tops.length === 2 ? [11, 36] : [23],
            );
          }
          const lines = [
            ...(root
              .querySelector(`[data-testid='panel-control'][data-id='${control.id}']`)
              ?.querySelectorAll("[data-testid='list-value']") ?? []),
          ];
          for (const line of lines) {
            expect(Number(line.getAttribute("x"))).toBe(controlBox(control, tabRows).left + 8);
          }
          wrapped += tops.length === 2 ? 1 : 0;
        }
        cleanup();
      }
    }
    expect(wrapped).toBeGreaterThan(0);
  });

  it("B8-SCR-071 every control of a page with two rows of tabs ends at or above y 871, the footer line", () => {
    const twoRowPages = allPages().filter((page) => page.menu.submenus.length > 0);
    expect(twoRowPages.length).toBeGreaterThan(8);
    for (const page of twoRowPages) {
      for (const control of pageOf(page.menu, { submenu: page.submenu, tab: page.tab }).controls) {
        const box = controlBox(control, 2);
        expect(
          box.top + box.height,
          `${page.menu.id} ${page.tab ?? ""} ${control.id}`,
        ).toBeLessThanOrEqual(871);
      }
    }
    expect(rowTop(6, 2) + 58).toBe(826);
  });
});
