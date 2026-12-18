import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { TranslationKey } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { catalogueText } from "../catalogue.test-support.js";
import { pageOf } from "../menus/menu-pages.js";
import { liveMenu } from "../menus/menu-scene.js";
import { NO_ALARM_SCENE } from "../menus/menu-values.js";
import { NIBP_MENU } from "../menus/nibp-menu.js";
import { panelStep } from "../menus/panel-reducer.js";
import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { plainText } from "../plain-text.js";
import { centredCapTops, labelLines } from "./label-lines.js";
import { MenuPanel } from "./MenuPanel.js";
import {
  ASTERISK_ICON,
  CHEVRON,
  CONTROL_WIDTH,
  CUFF_ICON,
  FIELD_LABEL_PITCH_PX,
  FOOTER_LINE,
  LABEL_GAP_PX,
  SELECTION_BAR,
  SELECTION_HEIGHT,
  SELECTION_LINE,
  STOPWATCH_ICON,
  buttonLabelWidth,
  controlBox,
} from "./panel-layout.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type {
  ControlDefinition,
  MenuDefinition,
  MenuScene,
  PanelValues,
} from "../menus/menu-definition.js";
import type { PanelState } from "../menus/panel-state.js";
import type { NibpSignals } from "../nibp/nibp-signals.js";

afterEach(cleanup);

const IDLE = nibpSignalsOf(FRESH_NIBP);

/** The scene of the menu for the settings and the NIBP state. */
function sceneOf(
  nibp: Partial<NibpSignals> = {},
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
): MenuScene {
  return { leadSet: "limb5", settings, nibp: { ...IDLE, ...nibp }, ...NO_ALARM_SCENE };
}

function menuFor(scene: MenuScene): MenuDefinition {
  return liveMenu(NIBP_MENU, scene);
}

/** The values of the menu for a scene, with the progress of the NIBP Auto key. */
function valuesFor(scene: MenuScene, progress?: number): PanelValues {
  const values = menuFor(scene).valuesOf?.(scene.settings, scene);
  if (values === undefined) {
    throw new Error("The NIBP menu has no values");
  }
  return progress === undefined
    ? values
    : { ...values, progress: new Map([["nibpAuto", progress]]) };
}

function renderMenu(
  scene: MenuScene = sceneOf(),
  progress?: number,
  state?: PanelState,
  locale = "en",
): HTMLElement {
  const menu = menuFor(scene);
  const opened = panelStep(
    undefined,
    { type: "panel.open", menu: "nibp" },
    { menus: () => menu, values: valuesFor(scene) },
  ).state;
  if (opened === undefined) {
    throw new Error("The menu did not open");
  }
  return render(() => (
    <svg>
      <MenuPanel
        menu={menu}
        state={state ?? opened}
        values={valuesFor(scene, progress)}
        focus={undefined}
        i18n={createTranslator({ locale, catalogues })}
      />
    </svg>
  )).container;
}

function controlOfId(root: Element, id: string): Element {
  const found = root.querySelector(`[data-testid='panel-control'][data-id='${id}']`);
  if (found === null) {
    throw new Error(`No control ${id}`);
  }
  return found;
}

function one(root: Element, selector: string): Element {
  const found = root.querySelector(selector);
  if (found === null) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return found;
}

function definitionOf(id: string): ControlDefinition {
  const found = pageOf(NIBP_MENU, { submenu: undefined, tab: "setup" }).controls.find(
    (control) => control.id === id,
  );
  if (found === undefined) {
    throw new Error(`No control ${id}`);
  }
  return found;
}

/** A number attribute of a shape. */
function numberOf(shape: Element, name: string): number {
  return Number(shape.getAttribute(name));
}

/** The box `[left, top, right, bottom]` of one rect, circle or line, ends exclusive (strokes not counted). */
function shapeBox(shape: Element): readonly number[] {
  if (shape.tagName === "circle") {
    const radius = numberOf(shape, "r");
    const [cx, cy] = [numberOf(shape, "cx"), numberOf(shape, "cy")];
    return [cx - radius, cy - radius, cx + radius, cy + radius];
  }
  if (shape.tagName === "line") {
    const xs = [numberOf(shape, "x1"), numberOf(shape, "x2")];
    const ys = [numberOf(shape, "y1"), numberOf(shape, "y2")];
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const [x, y] = [numberOf(shape, "x"), numberOf(shape, "y")];
  return [x, y, x + numberOf(shape, "width"), y + numberOf(shape, "height")];
}

/** The box that the shapes of an icon cover, moved by its `translate`: `[left, top, right, bottom]` in px, the right and bottom ends exclusive. */
function inkBoxOf(icon: Element): readonly number[] {
  const match = /translate\((?<dx>[\d.]+) (?<dy>[\d.]+)\)/u.exec(
    icon.getAttribute("transform") ?? "",
  );
  const [dx, dy] = [Number(match?.groups?.["dx"] ?? 0), Number(match?.groups?.["dy"] ?? 0)];
  const boxes = [...icon.children].map(shapeBox);
  const lefts = boxes.map((box) => box.at(0) ?? 0);
  const tops = boxes.map((box) => box.at(1) ?? 0);
  const rights = boxes.map((box) => box.at(2) ?? 0);
  const bottoms = boxes.map((box) => box.at(3) ?? 0);
  return [
    dx + Math.min(...lefts),
    dy + Math.min(...tops),
    dx + Math.max(...rights),
    dy + Math.max(...bottoms),
  ];
}

describe("MonitorB8 NIBP menu panel: the look of the Setup tab", () => {
  it("B8-NBP-070 B8-SCR-071 the controls stand in the columns x 143 and x 443 on the rows of 77.5 px: the NIBP Auto key (137 px high) in rows 0 and 1, Cycle Time 2, Completed NIBP Volume 4, Display Format 5; Start Manual NIBP 0, Start STAT 1, Cuff Size 4, Auto Initial Inflate 5, Init. Pressure 6; the others 158 x 58 px", () => {
    const root = renderMenu();
    const boxes = [
      "nibpAuto",
      "cycleTime",
      "completedVolume",
      "displayFormat",
      "nibpManual",
      "nibpStat",
      "cuffSize",
      "autoInitialInflate",
      "initPressure",
    ].map((id) => {
      const box = controlBox(definitionOf(id), 1);
      return [id, box.left, box.top, box.width, box.height];
    });
    expect(boxes).toEqual([
      ["nibpAuto", 143, 222, 158, 137],
      ["cycleTime", 143, 377, 158, 58],
      ["completedVolume", 143, 532, 158, 58],
      ["displayFormat", 143, 610, 158, 58],
      ["nibpManual", 443, 222, 158, 58],
      ["nibpStat", 443, 300, 158, 58],
      ["cuffSize", 443, 532, 158, 58],
      ["autoInitialInflate", 443, 610, 158, 58],
      ["initPressure", 443, 687, 158, 58],
    ]);
    for (const control of pageOf(NIBP_MENU, { submenu: undefined, tab: "setup" }).controls) {
      const box = controlBox(control, 1);
      expect(box.top + box.height, control.id).toBeLessThan(FOOTER_LINE.top);
    }
    expect(SELECTION_HEIGHT).toBe(137);
    expect(root.querySelectorAll("[data-testid='panel-control']")).toHaveLength(9);
    expect(controlOfId(root, "nibpAuto").getAttribute("data-kind")).toBe("selection");
  });

  it("B8-NBP-070 the field labels stand right-aligned 6 px left of their controls: NIBP / Auto, Cycle / Time, Completed NIBP / Volume, Display / Format, Cuff / Size (8 px further left for its asterisk) and Init. Pressure / mmHg", () => {
    const root = renderMenu();
    const labels = [
      "nibpAuto",
      "cycleTime",
      "completedVolume",
      "displayFormat",
      "cuffSize",
      "initPressure",
    ].map((id) => [
      id,
      [...controlOfId(root, id).querySelectorAll("[data-testid='field-label']")].map(
        (text) => text.textContent,
      ),
    ]);
    expect(labels).toEqual([
      ["nibpAuto", ["NIBP", "Auto"]],
      ["cycleTime", ["Cycle", "Time"]],
      ["completedVolume", ["Completed", "NIBP Volume"]],
      ["displayFormat", ["Display", "Format"]],
      ["cuffSize", ["Cuff", "Size"]],
      ["initPressure", ["Init. Pressure", "mmHg"]],
    ]);
    const label = one(controlOfId(root, "cycleTime"), "[data-testid='field-label']");
    expect(label.getAttribute("x")).toBe(String(143 - LABEL_GAP_PX));
    expect(label.getAttribute("text-anchor")).toBe("end");
    const size = one(controlOfId(root, "cuffSize"), "[data-testid='field-label']");
    expect(size.getAttribute("x")).toBe(
      String(443 - LABEL_GAP_PX - ASTERISK_ICON.gap - ASTERISK_ICON.width),
    );
  });

  it("B8-NBP-070 OQ-1451 the stopwatch (20 x 24 px) stands at x 63..82, y 241..264, left of the two-line label NIBP / Auto: its lines 28 px apart, right-aligned at x 137 and centred on the top 58 px of the key (y 222..279)", () => {
    const root = renderMenu();
    const key = controlOfId(root, "nibpAuto");
    const auto = controlBox(definitionOf("nibpAuto"), 1);
    const stopwatch = one(key, "[data-testid='control-icon']");
    expect(stopwatch.getAttribute("data-icon")).toBe("stopwatch");
    expect(inkBoxOf(stopwatch)).toEqual([63, 241, 83, 265]);
    expect(inkBoxOf(stopwatch)).toEqual([
      auto.left - STOPWATCH_ICON.left,
      auto.top + STOPWATCH_ICON.top,
      auto.left - STOPWATCH_ICON.left + STOPWATCH_ICON.width,
      auto.top + STOPWATCH_ICON.top + STOPWATCH_ICON.height,
    ]);
    const lines = [...key.querySelectorAll("[data-testid='field-label']")];
    expect(lines.map((line) => line.getAttribute("x"))).toEqual(["137", "137"]);
    expect(lines.map((line) => line.getAttribute("text-anchor"))).toEqual(["end", "end"]);
    const capTops = centredCapTops(2, 222, 58, FIELD_LABEL_PITCH_PX, "field");
    expect(capTops).toEqual([231, 259]);
    expect(lines.map((line) => Number(line.getAttribute("y")))).toEqual(
      capTops.map((top) => baselineOf(top, "field")),
    );
  });

  it("B8-NBP-070 OQ-1451 the cuff (33 x 22 px) stands at x 376..408, y 240..261, 67 px left of Start Manual NIBP and centred on its height, and no other control has an icon", () => {
    const root = renderMenu();
    const icons = [...root.querySelectorAll("[data-testid='control-icon']")];
    expect(icons.map((icon) => icon.getAttribute("data-icon")).toSorted()).toEqual([
      "cuff",
      "stopwatch",
    ]);
    const cuff = one(controlOfId(root, "nibpManual"), "[data-testid='control-icon']");
    const manual = controlBox(definitionOf("nibpManual"), 1);
    expect(inkBoxOf(cuff)).toEqual([376, 240, 409, 262]);
    expect(inkBoxOf(cuff)).toEqual([
      manual.left - CUFF_ICON.offset,
      manual.top + (manual.height - CUFF_ICON.height) / 2,
      manual.left - CUFF_ICON.offset + CUFF_ICON.width,
      manual.top + (manual.height - CUFF_ICON.height) / 2 + CUFF_ICON.height,
    ]);
  });

  it("B8-NBP-070 B8-SCR-093 OQ-1451 the asterisk (5 x 7 px, menuAsterisk #F0E8B0) stands 3 px after the label line Size with its top at the cap top of that line, and the label block with it ends 6 px left of the field", () => {
    const root = renderMenu();
    expect(root.querySelectorAll("[data-testid='control-asterisk']")).toHaveLength(1);
    const cuff = controlOfId(root, "cuffSize");
    const asterisk = one(cuff, "[data-testid='control-asterisk']");
    expect(asterisk.getAttribute("stroke")).toBe("#F0E8B0");
    expect(asterisk.getAttribute("stroke")).toBe(SCREEN_THEME.menuAsterisk);
    const box = controlBox(definitionOf("cuffSize"), 1);
    const sizeLine = [...cuff.querySelectorAll("[data-testid='field-label']")][1];
    const anchor = Number(sizeLine?.getAttribute("x"));
    const capTop = centredCapTops(2, box.top, box.height, FIELD_LABEL_PITCH_PX, "field")[1];
    expect(capTop).toBe(569);
    expect(inkBoxOf(asterisk)).toEqual([anchor + 3, 569, anchor + 3 + 5, 569 + 7]);
    expect(inkBoxOf(asterisk)[2]).toBe(box.left - LABEL_GAP_PX);
    expect([ASTERISK_ICON.width, ASTERISK_ICON.height]).toEqual([5, 7]);
  });

  it("B8-SCR-073 B8-NBP-070 the 2 px white line of the NIBP Auto key is inset 15 px from both sides: x 158..285 at y 292..293", () => {
    const root = renderMenu();
    const line = one(controlOfId(root, "nibpAuto"), "[data-testid='selection-line']");
    expect(["x", "y", "width", "height"].map((name) => Number(line.getAttribute(name)))).toEqual([
      158, 292, 128, 2,
    ]);
    expect(SELECTION_LINE.inset).toBe(15);
  });

  it("B8-NBP-070 the buttons Start Manual NIBP and Start STAT act at once and have no chevron; Cuff Size and the two lists show their values with the triangle", () => {
    const root = renderMenu();
    expect(controlOfId(root, "nibpManual").querySelector("[data-testid='chevron']")).toBeNull();
    expect(controlOfId(root, "nibpStat").querySelector("[data-testid='chevron']")).toBeNull();
    expect(CHEVRON.width).toBe(7);
    expect(one(controlOfId(root, "cycleTime"), "[data-testid='list-value']").textContent).toBe(
      "15 min",
    );
    expect(one(controlOfId(root, "displayFormat"), "[data-testid='list-value']").textContent).toBe(
      "Sys/Dia (Mean)",
    );
    expect(one(controlOfId(root, "cuffSize"), "[data-testid='list-value']").textContent).toBe(
      "Adult",
    );
    expect(
      one(controlOfId(root, "completedVolume"), "[data-testid='control-body']").getAttribute(
        "fill",
      ),
    ).toBe(SCREEN_THEME.buttonFill);
    expect(controlOfId(root, "completedVolume").textContent).toContain("3");
  });
});

describe("MonitorB8 NIBP menu panel: the state of the buttons", () => {
  it("B8-NBP-012 B8-SCR-074 while a measurement runs Cancel NIBP is drawn buttonActive; idle it is buttonFill and reads Start Manual NIBP", () => {
    const idle = renderMenu();
    expect(
      one(controlOfId(idle, "nibpManual"), "[data-testid='control-body']").getAttribute("fill"),
    ).toBe(SCREEN_THEME.buttonFill);
    expect(
      [...controlOfId(idle, "nibpManual").querySelectorAll("[data-testid='control-label']")]
        .map((text) => text.textContent)
        .join(" "),
    ).toBe("Start Manual NIBP");
    cleanup();
    const running = renderMenu(sceneOf({ measuring: true }));
    expect(
      one(controlOfId(running, "nibpManual"), "[data-testid='control-body']").getAttribute("fill"),
    ).toBe(SCREEN_THEME.buttonActive);
    expect(controlOfId(running, "nibpManual").textContent).toContain("Cancel NIBP");
  });

  it("B8-NBP-012 B8-SCR-074 B8-SCR-073 OQ-1451 while NIBP Auto is on the key reads Stop Cycling on buttonActive above the line, with ON below it and the progress bar filled by the fraction of the cycle", () => {
    const idle = renderMenu();
    expect(controlOfId(idle, "nibpAuto").textContent).toContain("Start Cycling");
    expect(one(controlOfId(idle, "nibpAuto"), "[data-testid='selection-state']").textContent).toBe(
      "",
    );
    expect(controlOfId(idle, "nibpAuto").querySelector("[data-testid='selection-bar']")).toBeNull();
    cleanup();
    const cycling = renderMenu(sceneOf({ cycling: true }), 0.25);
    const key = controlOfId(cycling, "nibpAuto");
    expect(one(key, "[data-testid='control-body']").getAttribute("fill")).toBe(
      SCREEN_THEME.buttonActive,
    );
    expect(key.textContent).toContain("Stop Cycling");
    expect(one(key, "[data-testid='selection-state']").textContent).toBe("ON");
    const bar = one(key, "[data-testid='selection-bar']");
    expect(bar.getAttribute("data-fill")).toBe("0.25");
    const fill = one(bar, "[data-testid='selection-bar-fill']");
    expect(Number(fill.getAttribute("width"))).toBeCloseTo(
      (CONTROL_WIDTH - 2 * SELECTION_BAR.inset - 4) * 0.25,
      5,
    );
    const box = controlBox(definitionOf("nibpAuto"), 1);
    expect(Number(fill.getAttribute("y")) + Number(fill.getAttribute("height"))).toBeLessThan(
      box.top + box.height - SELECTION_BAR.bottomInset,
    );
    const outline = one(bar, "rect[stroke]");
    const half = SELECTION_BAR.outline / 2;
    const left = Number(outline.getAttribute("x")) - half;
    const top = Number(outline.getAttribute("y")) - half;
    const right = left + Number(outline.getAttribute("width")) + SELECTION_BAR.outline;
    const bottom = top + Number(outline.getAttribute("height")) + SELECTION_BAR.outline;
    expect([left, top, right - 1, bottom - 1]).toEqual([169, 326, 274, 344]);
    expect([SELECTION_BAR.height, SELECTION_BAR.outline, SELECTION_BAR.inset]).toEqual([19, 2, 26]);
    expect(box.top + box.height - bottom).toBe(SELECTION_BAR.bottomInset);
  });

  it("B8-NBP-012 B8-SCR-074 Stop STAT is buttonActive while STAT runs", () => {
    const root = renderMenu(sceneOf({ stat: true }));
    expect(
      one(controlOfId(root, "nibpStat"), "[data-testid='control-body']").getAttribute("fill"),
    ).toBe(SCREEN_THEME.buttonActive);
    expect(controlOfId(root, "nibpStat").textContent).toContain("Stop STAT");
  });
});

describe("MonitorB8 NIBP menu panel: Init. Pressure and the list Cycle Time", () => {
  it("B8-NBP-075 B8-SCR-075 while Auto Initial Inflate is checked Init. Pressure is greyed: no fill, a 1 px outline in buttonFill, the value 135 in textDisabled; unchecked it is enabled with 135", () => {
    const greyed = renderMenu();
    const field = controlOfId(greyed, "initPressure");
    expect(field.getAttribute("data-enabled")).toBe("false");
    expect(field.querySelector("[data-testid='control-body']")).toBeNull();
    expect(field.querySelector("[data-testid='spinner-field']")).toBeNull();
    const outline = one(field, "rect[stroke]");
    expect([outline.getAttribute("fill"), outline.getAttribute("stroke")]).toEqual([
      "none",
      SCREEN_THEME.buttonFill,
    ]);
    expect(outline.getAttribute("stroke-width")).toBe("1");
    expect(one(field, "[data-testid='spinner-value']").getAttribute("fill")).toBe(
      SCREEN_THEME.textDisabled,
    );
    expect(field.textContent).toContain("135");
    cleanup();
    const unchecked = renderMenu(
      sceneOf(
        {},
        {
          ...monitorB8FactoryProfile,
          nibp: { ...monitorB8FactoryProfile.nibp, autoInitialInflate: false },
        },
      ),
    );
    expect(controlOfId(unchecked, "initPressure").getAttribute("data-enabled")).toBe("true");
    expect(controlOfId(unchecked, "initPressure").textContent).toContain("135");
  });

  it("B8-NBP-071 B8-SCR-086 the list Cycle Time opens with five visible rows and a scroll bar, the current value 15 min highlighted", () => {
    const root = renderMenu(sceneOf(), undefined, {
      menu: "nibp",
      submenu: undefined,
      tab: "setup",
      mode: "list",
      control: "cycleTime",
      highlight: 7,
      scroll: 5,
      parent: undefined,
      openedBy: undefined,
    });
    const list = one(root, "[data-testid='panel-list']");
    expect(list.getAttribute("data-rows")).toBe("5");
    const rows = [...list.querySelectorAll("[data-testid='list-row']")];
    expect(rows.map((row) => row.textContent)).toEqual([
      "5 min",
      "10 min",
      "15 min",
      "20 min",
      "30 min",
    ]);
    expect(list.querySelector("[data-testid='scroll-bar']")).not.toBeNull();
  });
});

/** The lines of a catalogue text. */
function linesOf(locale: string, key: TranslationKey | undefined): readonly string[] {
  return (catalogueText(locale, key ?? "device.monitorB8.name") ?? "").split("\n");
}

/** The field label of a control, if it has one. */
function fieldLabelOf(control: ControlDefinition): TranslationKey | undefined {
  return control.kind === "list" || control.kind === "volume" || control.kind === "spinner"
    ? control.labelKey
    : undefined;
}

/** The width a button-like label may take: a button leaves the chevron's margin, or the 8 px edge inset without a chevron; a check box the mark. */
function labelWidthOf(control: ControlDefinition): number {
  if (control.kind !== "button") {
    return CONTROL_WIDTH - CHECKBOX_LABEL_MARGIN_PX;
  }
  return buttonLabelWidth(CONTROL_WIDTH, control.chevron);
}

/** The margin of the label of a check box or a selection key (the mark and its gap, OQ-1431). */
const CHECKBOX_LABEL_MARGIN_PX = 36;

/** The controls whose label stands inside them. */
function labelledInside(control: ControlDefinition): boolean {
  return control.kind === "button" || control.kind === "selection" || control.kind === "checkbox";
}

describe("MonitorB8 NIBP menu panel: languages", () => {
  it.each(["en", "cs", "uk"])(
    "B8-NBP-070 in %s every field label has at most two lines of at most 131 px, between the panel edge and its control",
    (locale) => {
      const controls = pageOf(NIBP_MENU, { submenu: undefined, tab: "setup" }).controls;
      for (const key of controls.map(fieldLabelOf)) {
        const lines = linesOf(locale, key);
        expect(lines.length).toBeLessThanOrEqual(2);
        for (const line of lines) {
          expect(textWidthPx(line, "field"), `${locale} ${line}`).toBeLessThanOrEqual(131);
        }
      }
    },
  );

  it.each(["en", "cs", "uk"])(
    "B8-NBP-012 in %s every button label fits its button in at most two lines, in every state",
    (locale) => {
      const translator = createTranslator({ locale, catalogues });
      for (const scene of [sceneOf(), sceneOf({ measuring: true, cycling: true, stat: true })]) {
        const inside = (menuFor(scene).tabs[0]?.controls ?? []).filter(labelledInside);
        for (const control of inside) {
          const key = "labelKey" in control ? control.labelKey : undefined;
          const width = labelWidthOf(control);
          const lines = labelLines(
            plainText(translator, key ?? "device.monitorB8.name"),
            "button",
            width,
          );
          expect(lines.length, `${locale} ${control.id}`).toBeLessThanOrEqual(2);
          for (const line of lines) {
            expect(
              textWidthPx(line, "button"),
              `${locale} ${control.id} ${line}`,
            ).toBeLessThanOrEqual(width);
          }
        }
      }
    },
  );
});
