import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { TranslationKey } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import { monitorB8Menus } from "../menus/catalogue.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { pageOf } from "../menus/menu-pages.js";
import { liveMenu } from "../menus/menu-scene.js";
import { NO_ALARM_SCENE } from "../menus/menu-values.js";
import { panelStep } from "../menus/panel-reducer.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { MenuPanel } from "./MenuPanel.js";
import { FIELD_SYMBOL_GAP_PX, PANEL_BOX, controlBox } from "./panel-layout.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";

import type {
  ControlDefinition,
  MenuDefinition,
  MenuLookup,
  MenuScene,
} from "../menus/menu-definition.js";

afterEach(cleanup);

const SCENE: MenuScene = {
  leadSet: "limb5",
  settings: monitorB8FactoryProfile,
  nibp: nibpSignalsOf(FRESH_NIBP),
  ...NO_ALARM_SCENE,
};

function menuNamed(id: string): MenuDefinition {
  const menu = monitorB8Menus(id);
  if (menu === undefined) {
    throw new Error(`No menu ${id}`);
  }
  return liveMenu(menu, SCENE);
}

/** The ECG menu with its tab `HR/PR Alarms` disabled, a look of a tab that no real menu has. */
function ecgWithDisabledTab(): MenuDefinition {
  const menu = menuNamed("ecg");
  return {
    ...menu,
    submenus: menu.submenus.map((submenu) => ({
      ...submenu,
      tabs: submenu.tabs.map((tab) => (tab.id === "hrPrAlarms" ? { ...tab, enabled: false } : tab)),
    })),
  };
}

function renderMenu(id: string, locale = "en", menu: MenuDefinition = menuNamed(id)): HTMLElement {
  const lookup: MenuLookup = (name) => (name === id ? menu : undefined);
  const env = { menus: lookup, values: NO_VALUES };
  const state = panelStep(undefined, { type: "panel.open", menu: id }, env).state;
  if (state === undefined) {
    throw new Error("The menu did not open");
  }
  return render(() => (
    <svg>
      <MenuPanel
        menu={menu}
        state={state}
        values={NO_VALUES}
        focus={undefined}
        i18n={createTranslator({ locale, catalogues })}
      />
    </svg>
  )).container;
}

function one(root: Element, selector: string): Element {
  const found = root.querySelector(selector);
  if (found === null) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return found;
}

/** The controls of the Setup tab of a menu. */
function setupControls(id: string): readonly ControlDefinition[] {
  const menu = menuNamed(id);
  return pageOf(menu, { submenu: menu.submenus[0]?.id, tab: "setup" }).controls;
}

/** The label of a field, or the heading of a radio group; none for a button. */
function fieldLabelKey(entry: ControlDefinition): TranslationKey | undefined {
  if (entry.kind === "radio") {
    return entry.heading;
  }
  return entry.kind === "list" || entry.kind === "spinner" || entry.kind === "volume"
    ? entry.labelKey
    : undefined;
}

/** Every key a control of the page shows: its label, its heading and the keys of its choices. */
function keysOf(entry: ControlDefinition): readonly TranslationKey[] {
  const label = "labelKey" in entry && entry.labelKey !== undefined ? [entry.labelKey] : [];
  const heading = entry.kind === "radio" && entry.heading !== undefined ? [entry.heading] : [];
  const choices =
    entry.kind === "list"
      ? entry.choices.flatMap((choice) => (choice.kind === "key" ? [choice.key] : []))
      : [];
  return [...label, ...heading, ...choices];
}

describe("MonitorB8 menu panel: the controls of the parameter menus", () => {
  it("B8-ECG-051 OQ-1435 the heart stands right of the field Beat Source, centred on its height", () => {
    const root = renderMenu("ecg");
    const control = setupControls("ecg").find((entry) => entry.id === "beatSource");
    if (control === undefined) {
      throw new Error("The ECG menu has no Beat Source");
    }
    const box = controlBox(control, 2);
    const heart = one(root, "[data-testid='control-heart']");
    expect(heart.getAttribute("transform")).toBe(
      `translate(${String(box.left + box.width + FIELD_SYMBOL_GAP_PX)} ${String(box.top + Math.round((box.height - 14) / 2))})`,
    );
    expect(root.querySelectorAll("[data-testid='control-heart']")).toHaveLength(1);
    expect(heart.getAttribute("fill")).toBe(SCREEN_THEME.menuText);
  });

  it("B8-ECG-051 OQ-1375 the open list Hemo Sweep Speed shows its four rows below its field in row 4 (y 671..902), ends inside the panel and is drawn after the footer and the exit key, so it is not hidden by them", () => {
    const menu = menuNamed("ecg");
    const lookup: MenuLookup = (name) => (name === "ecg" ? menu : undefined);
    const opened = panelStep(
      undefined,
      { type: "panel.open", menu: "ecg" },
      { menus: lookup, values: NO_VALUES },
    ).state;
    if (opened === undefined) {
      throw new Error("The menu did not open");
    }
    const root = render(() => (
      <svg>
        <MenuPanel
          menu={menu}
          state={{ ...opened, mode: "list", control: "hemoSweepSpeed", highlight: 0, scroll: 0 }}
          values={NO_VALUES}
          focus={undefined}
          i18n={createTranslator({ locale: "en", catalogues })}
        />
      </svg>
    )).container;
    const list = one(root, "[data-testid='panel-list']");
    expect(list.getAttribute("data-rows")).toBe("4");
    const rows = [...list.querySelectorAll("[data-testid='list-row']")].map((row) => {
      const rect = one(row, "rect");
      return [Number(rect.getAttribute("y")), Number(rect.getAttribute("height"))];
    });
    expect(rows).toEqual([
      [671, 58],
      [729, 58],
      [787, 58],
      [845, 58],
    ]);
    const last = rows.at(-1) ?? [0, 0];
    expect((last[0] ?? 0) + (last[1] ?? 0) - 1).toBe(902);
    expect((last[0] ?? 0) + (last[1] ?? 0)).toBeLessThanOrEqual(PANEL_BOX.top + PANEL_BOX.height);
    const exit = one(root, "[data-testid='panel-exit']");
    expect(exit.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeGreaterThan(
      0,
    );
  });

  it("B8-ECG-051 B8-SCR-072 the field labels of the lead lists stand left of their controls", () => {
    const root = renderMenu("ecg");
    const labels = [
      ...root.querySelectorAll(
        "[data-testid='panel-control'][data-id^='ecg'] [data-testid='field-label']",
      ),
    ].map((label) => label.textContent);
    expect(labels.slice(0, 6)).toEqual(["ECG 1", "Lead", "ECG 2", "Lead", "ECG 3", "Lead"]);
  });

  it("B8-SCR-075 OQ-1434 a disabled tab is drawn with its label in textDisabled and a 1 px outline in buttonFill; an enabled tab is not", () => {
    const root = renderMenu("ecg", "en", ecgWithDisabledTab());
    const tabs = [...root.querySelectorAll("[data-testid='panel-tab'][data-level='tab']")];
    const disabled = tabs.filter((tab) => tab.getAttribute("data-enabled") === "false");
    expect(disabled.map((tab) => tab.getAttribute("data-id"))).toEqual(["hrPrAlarms"]);
    const [alarm] = disabled;
    expect(alarm?.querySelector("rect[stroke-width='1']")?.getAttribute("stroke")).toBe(
      SCREEN_THEME.buttonFill,
    );
    expect(alarm?.querySelector("text")?.getAttribute("fill")).toBe(SCREEN_THEME.textDisabled);
    const enabled = tabs.filter((tab) => tab.getAttribute("data-enabled") === "true");
    expect(enabled.length).toBe(3);
    expect(enabled.every((tab) => tab.querySelector("rect[stroke-width='1']") === null)).toBe(true);
  });

  it("B8-SPO-021 OQ-1436 the radio group Sensitivity has its heading left of the first button only", () => {
    const root = renderMenu("spo2");
    const headings = [...root.querySelectorAll("[data-testid='field-label']")].map(
      (label) => label.textContent,
    );
    expect(headings.filter((text) => text === "Sensitivity")).toHaveLength(1);
    const first = one(root, "[data-testid='panel-control'][data-id='sensitivityNormal']");
    const second = one(root, "[data-testid='panel-control'][data-id='sensitivityMaximum']");
    expect(first.querySelector("[data-testid='field-label']")?.textContent).toBe("Sensitivity");
    expect(second.querySelector("[data-testid='field-label']")).toBeNull();
  });

  it("B8-CO2-015 OQ-1436 the lists FiO2 level and N2O level are drawn with no value", () => {
    const root = renderMenu("co2");
    for (const id of ["fio2Level", "n2oLevel"]) {
      const control = one(root, `[data-testid='panel-control'][data-id='${id}']`);
      expect(control.getAttribute("data-kind")).toBe("list");
      expect(control.getAttribute("data-enabled")).toBe("true");
    }
  });

  it.each(["en", "cs", "uk"])(
    "B8-ECG-051 B8-SPO-021 B8-CO2-014 B8-TMP-006 every label of the Setup tabs of the four menus exists in %s and differs from its key",
    (locale) => {
      for (const id of ["ecg", "spo2", "co2", "temperature"]) {
        for (const key of setupControls(id).flatMap(keysOf)) {
          const text = catalogueText(locale, key) ?? "";
          expect(text, `${locale} ${key}`).not.toBe("");
          expect(text).not.toContain("device.monitorB8");
        }
      }
    },
  );

  it("B8-ECG-051 B8-SPO-021 B8-CO2-014 B8-TMP-006 B8-SCR-072 OQ-1435 every field label of the Setup tabs has at most two lines of at most 131 px in every language, so that it stays between the column of its control and the one before and inside the panel", () => {
    const MAX_LABEL_WIDTH_PX = 131;
    for (const locale of ["en", "cs", "uk"]) {
      for (const id of ["ecg", "spo2", "co2", "temperature"]) {
        for (const key of setupControls(id).flatMap((entry) => fieldLabelKey(entry) ?? [])) {
          const lines = (catalogueText(locale, key) ?? "").split("\n");
          expect(lines.length, `${locale} ${key}`).toBeLessThanOrEqual(2);
          for (const line of lines) {
            expect(textWidthPx(line, "field"), `${locale} ${key} ${line}`).toBeLessThanOrEqual(
              MAX_LABEL_WIDTH_PX,
            );
          }
        }
      }
    }
  });
});
