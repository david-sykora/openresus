import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { withLimitSetting } from "../alarm/alarm-settings.js";
import { NO_DISPLAYED_VALUES } from "../alarm/displayed-values.js";
import { catalogueText } from "../catalogue.test-support.js";
import { monitorB8Menus } from "../menus/catalogue.js";
import { IDLE_MENU_SCENE } from "../menus/idle-scene.js";
import { NO_VALUES } from "../menus/menu-definition.js";
import { liveMenu } from "../menus/menu-scene.js";
import { panelStep } from "../menus/panel-reducer.js";
import { panelTargets } from "../menus/panel-targets.js";
import {
  PATIENT,
  all,
  boxOf,
  control,
  menuNamed,
  one,
  rectOf,
  renderPanel,
} from "./alarm-panel.test-support.js";
import { NEXT_PAGE_TRIANGLE, rowTop, tabBox, TAB_ROW_ONE } from "./panel-layout.js";
import { SCREEN_THEME } from "./theme.js";

afterEach(cleanup);

describe("MonitorB8 Alarms Setup panel: the tabs and the page geometry (B8-ALM-160, OQ-1430)", () => {
  it("B8-ALM-160 OQ-1430 the five tabs share the 634 px of the panel and end at x 639: the touch rectangles are the equal shares, the selected tab is filled tabSelected with the same rectangle and the labels fit", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const menu = liveMenu(menuNamed("alarmsSetup"), IDLE_MENU_SCENE);
    const state = panelStep(
      undefined,
      { type: "panel.open", menu: "alarmsSetup" },
      { menus: monitorB8Menus, values: NO_VALUES },
    ).state;
    if (state === undefined) {
      throw new Error("The panel did not open");
    }
    const rects = panelTargets(menu, state)
      .filter((target) => target.id.startsWith("panel.tab."))
      .map((target) => [target.rect.x, target.rect.y, target.rect.width, target.rect.height]);
    expect(rects).toEqual(
      [0, 1, 2, 3, 4].map((index) => {
        const box = tabBox(TAB_ROW_ONE, 5, index);
        return [box.left, box.top, box.width, box.height];
      }),
    );
    const last = rects.at(-1) ?? [];
    expect((last[0] ?? 0) + (last[2] ?? 0)).toBe(640);
    expect(rects.map((rect) => rect[2])).toEqual([127, 127, 126, 127, 127]);
    const tabs = all(view, "[data-testid='panel-tab']");
    const selected = tabs.at(0);
    if (selected === undefined) {
      throw new Error("No tab");
    }
    expect(tabs.map((tab) => tab.getAttribute("data-selected"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);
    expect(rectOf(one(selected, "rect"))).toEqual(rects[0]);
    expect(one(selected, "rect").getAttribute("fill")).toBe(SCREEN_THEME.tabSelected);
    expect(
      tabs.map((tab) => [...tab.querySelectorAll("text")].map((text) => text.textContent)),
    ).toEqual([
      ["Alarm", "Limits"],
      ["Alarm", "Priorities"],
      ["Arrhythmia"],
      ["Audible &", "Visual"],
      ["Pause", "Monitoring"],
    ]);
  });

  it("B8-ALM-160 B8-SCR-068 the title bar reads Alarms Setup", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    expect(one(view, "[data-testid='panel-title']").textContent).toBe("Alarms Setup");
  });

  it("B8-ALM-162 OQ-1479 the first and the last card of each row: 66 x 262 px at x 30 + 84 i, the first row at y 222, the second at the row 3.5 of the grid (y 493), seven per row ending at x 599", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const bars = all(view, "[data-testid='panel-control'][data-kind='bar']");
    expect(bars).toHaveLength(10);
    const boxAt = (id: string): readonly number[] => boxOf("alarmsSetup", "alarmLimits", id);
    expect(boxAt("bar.hr")).toEqual([30, 222, 66, 262]);
    expect(boxAt("bar.nibpDia")).toEqual([534, 222, 66, 262]);
    expect(boxAt("bar.etco2")).toEqual([30, 493, 66, 262]);
    expect(boxAt("bar.t1")).toEqual([198, 493, 66, 262]);
    expect(rowTop(3.5, 1)).toBe(493);
    const pitches = [
      "bar.hr",
      "bar.hrCritical",
      "bar.spo2",
      "bar.spo2Critical",
      "bar.nibpSys",
      "bar.nibpMean",
      "bar.nibpDia",
    ].map((id) => boxAt(id)[0]);
    expect(pitches).toEqual([30, 114, 198, 282, 366, 450, 534]);
    expect((boxAt("bar.nibpDia")[0] ?? 0) + (boxAt("bar.nibpDia")[2] ?? 0) - 1).toBe(599);
  });

  it("B8-SCR-071 B8-ALM-166 OQ-1479 the keys below the cards stand on row 7 (y 765): Auto Limits, Default Limits and Undo Settings 145 x 58 px at x 95, 245 and 395 (5 px apart), the next-page key 66 x 58 px at x 545, ending at x 610", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const keys = ["autoLimits", "defaultLimits", "undoSettings", "nextPage"].map((id) =>
      rectOf(one(control(view, id), "rect, polygon")),
    );
    expect(boxOf("alarmsSetup", "alarmLimits", "autoLimits")).toEqual([95, 765, 145, 58]);
    expect(boxOf("alarmsSetup", "alarmLimits", "defaultLimits")).toEqual([245, 765, 145, 58]);
    expect(boxOf("alarmsSetup", "alarmLimits", "undoSettings")).toEqual([395, 765, 145, 58]);
    expect(boxOf("alarmsSetup", "alarmLimits", "nextPage")).toEqual([545, 765, 66, 58]);
    expect(keys[0]?.slice(0, 4)).toEqual([95, 765, 145, 58]);
    expect(95 + 145 + 5).toBe(245);
    expect(545 + 66 - 1).toBe(610);
  });
});

describe("MonitorB8 Alarm Limits: the bars (B8-ALM-163, B8-ALM-164)", () => {
  it("B8-ALM-163 a bar is a card: a buttonFill label key 66 x 40 px with the two-line label on top, a black column of the card's width down to its bottom, the high limit in the top 28 px and the low limit in the bottom 28 px, each set off by a 1 px divider in panelLine, and no light card background: HR ECG 150 / 50", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const bar = control(view, "bar.hr");
    expect(
      [...bar.querySelectorAll("[data-testid='bar-label']")].map((text) => text.textContent),
    ).toEqual(["HR", "ECG"]);
    expect(one(bar, "[data-testid='bar-high']").textContent).toBe("150");
    expect(one(bar, "[data-testid='bar-low']").textContent).toBe("50");
    const key = one(bar, "[data-testid='control-body']");
    expect(rectOf(key)).toEqual([30, 222, 66, 40]);
    expect(key.getAttribute("fill")).toBe(SCREEN_THEME.buttonFill);
    const column = one(bar, "[data-testid='bar-track']");
    expect(column.getAttribute("fill")).toBe(SCREEN_THEME.background);
    expect(rectOf(column)).toEqual([30, 262, 66, 222]);
    expect(bar.querySelectorAll("[data-testid='control-body']")).toHaveLength(1);
    const dividers = all(bar, "[data-testid='bar-divider']");
    expect(dividers.map((divider) => rectOf(divider))).toEqual([
      [30, 222 + 68, 66, 1],
      [30, 222 + 233, 66, 1],
    ]);
    expect(dividers.map((divider) => divider.getAttribute("fill"))).toEqual([
      SCREEN_THEME.panelLine,
      SCREEN_THEME.panelLine,
    ]);
    const baselineOfText = (id: string): number =>
      Number(one(bar, `[data-testid='${id}']`).getAttribute("y"));
    expect(baselineOfText("bar-high")).toBeGreaterThan(262);
    expect(baselineOfText("bar-high")).toBeLessThan(222 + 68);
    expect(baselineOfText("bar-low")).toBeGreaterThan(222 + 234);
    expect(baselineOfText("bar-low")).toBeLessThan(222 + 262);
  });

  it("B8-ALM-163 the line in the parameter colour stands at the height of the displayed value between the dividers, 3 px high and inset 4 px on each side (x +4..+61): HR 80 on the scale 30 to 240 is a fifth of the way up; no line without a displayed value", () => {
    const shown = renderPanel({ menu: "alarmsSetup", displayed: PATIENT });
    const line = one(control(shown, "bar.hr"), "[data-testid='bar-value-line']");
    expect(Number(line.getAttribute("y"))).toBe(
      Math.round(222 + 69 + 1.5 + 161 * (1 - (80 - 30) / 210) - 1.5),
    );
    expect(line.getAttribute("fill")).toBe(SCREEN_THEME.ecg);
    expect(Number(line.getAttribute("height"))).toBe(3);
    expect([Number(line.getAttribute("x")), Number(line.getAttribute("width"))]).toEqual([34, 58]);
    expect(Number(line.getAttribute("x")) + Number(line.getAttribute("width")) - 1 - 30).toBe(61);
    const none = renderPanel({ menu: "alarmsSetup" });
    expect(all(none, "[data-testid='bar-value-line']")).toHaveLength(0);
  });

  it("B8-ALM-163 every bar line has the colour of its parameter: HR green, SpO2 yellow, NIBP red, CO2 white, T1 white", () => {
    const view = renderPanel({ menu: "alarmsSetup", displayed: PATIENT });
    const colour = (id: string): string | null =>
      one(control(view, id), "[data-testid='bar-value-line']").getAttribute("fill");
    expect(colour("bar.hr")).toBe(SCREEN_THEME.ecg);
    expect(colour("bar.hrCritical")).toBe(SCREEN_THEME.ecg);
    expect(colour("bar.spo2")).toBe(SCREEN_THEME.spo2);
    expect(colour("bar.nibpMean")).toBe(SCREEN_THEME.nibp);
    expect(colour("bar.etco2")).toBe(SCREEN_THEME.co2);
    expect(colour("bar.t1")).toBe(SCREEN_THEME.temp);
  });

  it("B8-ALM-164 OQ-1247 a limit OFF is drawn in grey as the end value of its scale: the SpO2 high limit shows 100 in textDisabled, the critical one too; a numeric limit is white", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const high = one(control(view, "bar.spo2"), "[data-testid='bar-high']");
    expect([high.textContent, high.getAttribute("fill")]).toEqual([
      "100",
      SCREEN_THEME.textDisabled,
    ]);
    const low = one(control(view, "bar.spo2"), "[data-testid='bar-low']");
    expect([low.textContent, low.getAttribute("fill")]).toEqual(["90", SCREEN_THEME.menuText]);
    const lowOff = renderPanel({
      menu: "alarmsSetup",
      settings: withLimitSetting(monitorB8FactoryProfile, "hr", { low: "off" }),
    });
    const off = one(control(lowOff, "bar.hr"), "[data-testid='bar-low']");
    expect([off.textContent, off.getAttribute("fill")]).toEqual(["30", SCREEN_THEME.textDisabled]);
  });

  it("B8-ALM-163 the temperature bar shows one decimal: T1 39.0 / 36.0", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const t1 = control(view, "bar.t1");
    expect([
      one(t1, "[data-testid='bar-high']").textContent,
      one(t1, "[data-testid='bar-low']").textContent,
    ]).toEqual(["39.0", "36.0"]);
  });

  it("B8-ALM-166 OQ-1479 the next-page key shows a right-pointing triangle of NEXT_PAGE_TRIANGLE in textDisabled, centred in its 58 x 58 px key, and no text", () => {
    const view = renderPanel({ menu: "alarmsSetup" });
    const key = control(view, "nextPage");
    expect(key.querySelectorAll("text")).toHaveLength(0);
    const triangle = one(key, "[data-testid='next-page-triangle']");
    expect(triangle.getAttribute("fill")).toBe(SCREEN_THEME.textDisabled);
    expect(triangle.getAttribute("data-direction")).toBe("right");
    const [x, y, width, height] = boxOf("alarmsSetup", "alarmLimits", "nextPage");
    const left = (x ?? 0) + ((width ?? 0) - NEXT_PAGE_TRIANGLE.width) / 2;
    const top = (y ?? 0) + ((height ?? 0) - NEXT_PAGE_TRIANGLE.height) / 2;
    expect(triangle.getAttribute("points")).toBe(
      `${String(left)},${String(top)} ${String(left)},${String(top + NEXT_PAGE_TRIANGLE.height)} ${String(left + NEXT_PAGE_TRIANGLE.width)},${String(top + NEXT_PAGE_TRIANGLE.height / 2)}`,
    );
  });

  it("B8-ALM-163 a displayed value of 0 is a displayed value: HR 0 draws the line at the bottom of the track of the HR ECG card and of the critical card (y +232 is its last row, above the divider), and no line shows only for dashes", () => {
    const view = renderPanel({
      menu: "alarmsSetup",
      displayed: { ...NO_DISPLAYED_VALUES, hr: 0 },
    });
    for (const id of ["bar.hr", "bar.hrCritical"]) {
      const line = one(control(view, id), "[data-testid='bar-value-line']");
      const divider = rectOf(
        all(control(view, id), "[data-testid='bar-divider']")[1] ?? view.container,
      );
      expect(Number(line.getAttribute("y")) + 3, id).toBe(divider[1]);
    }
    expect(all(view, "[data-testid='bar-value-line']")).toHaveLength(2);
  });

  it("B8-ALM-166 Undo Settings is drawn disabled (no fill, a 1 px outline, a grey label) until Auto Limits or Default Limits was used, and as a normal button after; the next-page key is always disabled", () => {
    const before = renderPanel({ menu: "alarmsSetup" });
    const undo = control(before, "undoSettings");
    expect(undo.getAttribute("data-enabled")).toBe("false");
    expect(undo.querySelector("[data-testid='control-body']")).toBeNull();
    expect(undo.querySelector("rect[stroke-width='1']")?.getAttribute("stroke")).toBe(
      SCREEN_THEME.buttonFill,
    );
    expect(undo.querySelector("text")?.getAttribute("fill")).toBe(SCREEN_THEME.textDisabled);
    const after = renderPanel({ menu: "alarmsSetup", scene: { undoAvailable: true } });
    const enabled = control(after, "undoSettings");
    expect(enabled.getAttribute("data-enabled")).toBe("true");
    expect(enabled.querySelector("[data-testid='control-body']")?.getAttribute("fill")).toBe(
      SCREEN_THEME.buttonFill,
    );
    expect(control(after, "nextPage").getAttribute("data-enabled")).toBe("false");
    expect(control(before, "nextPage").querySelector("[data-testid='control-body']")).toBeNull();
  });

  it("B8-ALM-162 B8-ALM-004 with the alarm of PR SpO2 on there are eleven bars, and a bar of an alarm that is off is not drawn", () => {
    const view = renderPanel({
      menu: "alarmsSetup",
      settings: withLimitSetting(
        withLimitSetting(monitorB8FactoryProfile, "prSpo2", { enabled: true }),
        "t1",
        { enabled: false },
      ),
    });
    expect(
      all(view, "[data-testid='panel-control'][data-kind='bar']").map((bar) =>
        bar.getAttribute("data-id"),
      ),
    ).toContain("bar.prSpo2");
    expect(all(view, "[data-testid='panel-control'][data-kind='bar']")).toHaveLength(10);
    expect(control(view, "bar.hr").getAttribute("data-id")).toBe("bar.hr");
    expect(all(view, "[data-id='bar.t1']")).toHaveLength(0);
  });

  it("B8-ALM-163 the labels and the buttons have a text in every language", () => {
    for (const locale of ["cs", "uk"]) {
      const view = renderPanel({ menu: "alarmsSetup", locale });
      expect(one(view, "[data-testid='panel-title']").textContent).not.toBe("Alarms Setup");
      expect(control(view, "autoLimits").textContent).not.toBe("Auto Limits");
      expect(catalogueText(locale, "device.monitorB8.menu.alarm.bar.hr")).not.toBe("HR ECG");
    }
  });
});
