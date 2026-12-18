import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { plainText } from "../plain-text.js";
import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import { ViewKeyLabels } from "../twelve-lead/twelve-lead-key-labels.test-support.js";
import { cleanupDevices, stubBrowser, touchAt } from "../view.test-support.js";
import { labelLines } from "./label-lines.js";
import { buttonLabelWidth } from "./panel-layout.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import {
  AGE_BOX,
  GENDER_BOX,
  VIEW_TITLE,
  VIEW_TITLE_LINE,
  savedRowBox,
} from "./twelve-lead-layout.js";
import {
  cellCanvases,
  inView,
  keyLabels,
  one,
  openTwelveLeadDevice,
  slotPoint,
  touchSlot,
} from "./twelve-lead.test-support.js";

import type { RenderedDevice } from "../view.test-support.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

function texts(device: RenderedDevice, testId: string): readonly (string | null)[] {
  return inView(device, testId).map((element) => element.textContent);
}

/** Waits for the 10 s, takes one record and returns to the real-time view. */
function record(device: RenderedDevice, count = 1): void {
  device.host.clock.advanceBy(L12_COLLECT_MS);
  for (let taken = 0; taken < count; taken += 1) {
    touchSlot(device, 1);
    device.host.clock.advanceBy(L12_ANALYSIS_MS);
    touchSlot(device, 1);
    device.host.clock.advanceBy(1000);
  }
}

describe("MonitorB8 12 Lead Settings on the screen (B8-L12-024)", () => {
  it("B8-L12-024 the panel replaces the view in the same rectangle: the title 12 Lead Settings, Gender and Age with --- while unset, Confirm and Cancel in the key column", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    expect(one(device, "twelve-lead-title")?.textContent).toBe("12 Lead Settings");
    expect(one(device, "twelve-lead-view")?.getAttribute("data-phase")).toBe("settings");
    expect(texts(device, "list-value")).toEqual(["---"]);
    expect(texts(device, "spinner-value")).toEqual(["---"]);
    expect(keyLabels(device).filter((label) => label === "Confirm" || label === "Cancel")).toEqual([
      "Confirm",
      "Cancel",
    ]);
    expect(one(device, "twelve-lead-area")).toBeNull();
    expect(cellCanvases(device)).toHaveLength(0);
  });

  it("B8-L12-024 OQ-1497 the age shows its value after the first step, 50 years, and the edit state fills the spinner", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    touchAt(device, AGE_BOX.left + AGE_BOX.width - 20, AGE_BOX.top + 29);
    expect(texts(device, "spinner-value")).toEqual(["50"]);
    touchAt(device, AGE_BOX.left + 20, AGE_BOX.top + 29);
    expect(texts(device, "spinner-value")).toEqual(["49"]);
    device.runtime.send({ type: "knob.press" });
    const field = inView(device, "spinner-field")[0];
    expect(field?.getAttribute("fill")).toBe(SCREEN_THEME.editFill);
    device.runtime.send({ type: "knob.rotate", delta: 1 });
    expect(texts(device, "spinner-value")).toEqual(["50"]);
  });

  it("B8-L12-024 Confirm keeps the values, the next opening of the panel shows them, and Cancel leaves them", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    touchAt(device, GENDER_BOX.left + 79, GENDER_BOX.top + 29);
    touchAt(device, GENDER_BOX.left + 79, GENDER_BOX.top + 58 + 58 + 29);
    touchAt(device, AGE_BOX.left + AGE_BOX.width - 20, AGE_BOX.top + 29);
    touchSlot(device, 0);
    expect(one(device, "twelve-lead-view")?.getAttribute("data-phase")).toBe("realTime");
    touchSlot(device, 0);
    expect(texts(device, "list-value")).toEqual(["Female"]);
    expect(texts(device, "spinner-value")).toEqual(["50"]);
    touchAt(device, AGE_BOX.left + AGE_BOX.width - 20, AGE_BOX.top + 29);
    touchSlot(device, 8);
    touchSlot(device, 0);
    expect(texts(device, "spinner-value")).toEqual(["50"]);
  });

  it("B8-SCR-086 the open Gender list has two rows of 58 px as wide as the field, the current value highlighted", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    touchAt(device, GENDER_BOX.left + 79, GENDER_BOX.top + 29);
    const list = one(device, "panel-list");
    expect(list?.getAttribute("data-rows")).toBe("2");
    const rect = list?.querySelector("rect");
    expect(rect?.getAttribute("x")).toBe(String(GENDER_BOX.left));
    expect(rect?.getAttribute("y")).toBe(String(GENDER_BOX.top + GENDER_BOX.height));
    expect(rect?.getAttribute("width")).toBe(String(GENDER_BOX.width));
    expect(rect?.getAttribute("height")).toBe("58");
  });

  it("B8-SCR-086 B8-L12-024 while the Gender list is open its field has no focus outline, which returns when the list closes", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    touchAt(device, GENDER_BOX.left + 79, GENDER_BOX.top + 29);
    expect(one(device, "panel-list")).not.toBeNull();
    expect(inView(device, "focus-outline")).toHaveLength(0);
    touchAt(device, GENDER_BOX.left + 79, GENDER_BOX.top + 58 + 29);
    expect(one(device, "panel-list")).toBeNull();
    const outline = inView(device, "focus-outline");
    expect(outline).toHaveLength(1);
    expect(outline[0]?.getAttribute("x")).toBe(String(GENDER_BOX.left + 1.5));
    expect(outline[0]?.getAttribute("y")).toBe(String(GENDER_BOX.top + 1.5));
  });

  it("B8-L12-007 12 Lead Settings draws the title of the view with its left ink edge at x 15 over the same 2 px line, with no title bar, no header and no frame", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 0);
    const title = one(device, "twelve-lead-title");
    expect(title?.textContent).toBe("12 Lead Settings");
    expect(title?.getAttribute("x")).toBe(String(VIEW_TITLE.x));
    const line = one(device, "twelve-lead-title-line");
    expect(line?.getAttribute("width")).toBe(String(VIEW_TITLE_LINE.width));
    expect(line?.getAttribute("y")).toBe(String(VIEW_TITLE_LINE.top));
    expect(one(device, "twelve-lead-header")).toBeNull();
    expect(one(device, "twelve-lead-area")).toBeNull();
    const rects = [...(one(device, "twelve-lead-view")?.querySelectorAll("rect") ?? [])];
    expect(rects.some((rect) => rect.getAttribute("fill") === SCREEN_THEME.panelTitleFill)).toBe(
      false,
    );
  });
});

describe("MonitorB8 Saved Reports on the screen (B8-L12-023)", () => {
  it("B8-L12-023 OQ-1491 lists the records newest first with the local date and time of the acquisition, selects a row, and View and Previous Menu are the keys", () => {
    const device = openTwelveLeadDevice();
    record(device, 2);
    touchSlot(device, 7);
    expect(one(device, "twelve-lead-title")?.textContent).toBe("Saved Reports");
    expect(texts(device, "saved-row-text")).toEqual(["1970-01-01 00:00:12", "1970-01-01 00:00:10"]);
    expect(inView(device, "saved-row").map((row) => row.getAttribute("data-selected"))).toEqual([
      "true",
      "false",
    ]);
    touchAt(device, savedRowBox(1).left + 100, savedRowBox(1).top + 18);
    expect(inView(device, "saved-row").map((row) => row.getAttribute("data-selected"))).toEqual([
      "false",
      "true",
    ]);
    expect(
      keyLabels(device).filter((label) => label === "View" || label === "Previous Menu"),
    ).toEqual(["View", "Previous Menu"]);
  });

  it("B8-L12-007 B8-L12-023 OQ-1491 Saved Reports draws the same title and line and no title bar, and its rows are x 196..1253 from y 163, 36 px high, the text 12 px inside", () => {
    const device = openTwelveLeadDevice();
    record(device, 2);
    touchSlot(device, 7);
    const title = one(device, "twelve-lead-title");
    expect(title?.textContent).toBe("Saved Reports");
    expect(title?.getAttribute("x")).toBe(String(VIEW_TITLE.x));
    expect(one(device, "twelve-lead-title-line")?.getAttribute("x")).toBe("0");
    const fill = inView(device, "saved-row")[0]?.querySelector("rect");
    expect(["x", "y", "width", "height"].map((name) => Number(fill?.getAttribute(name)))).toEqual([
      196, 163, 1058, 36,
    ]);
    const text = inView(device, "saved-row-text");
    expect(text.map((entry) => entry.getAttribute("x"))).toEqual(["208", "208"]);
    expect(text.map((entry) => entry.getAttribute("y"))).toEqual(["187", "223"]);
    const outline = inView(device, "focus-outline")[0];
    expect(outline?.getAttribute("x")).toBe("197.5");
    expect(outline?.getAttribute("width")).toBe("1055");
  });

  it("B8-L12-023 with no record the list is empty and View is greyed", () => {
    const device = openTwelveLeadDevice();
    touchSlot(device, 7);
    expect(inView(device, "saved-row")).toHaveLength(0);
    expect(keyLabels(device)).toEqual(["View*", "Previous Menu"]);
  });

  it("B8-L12-023 TE-07 shows at most 15 rows", () => {
    const device = openTwelveLeadDevice();
    record(device, 16);
    touchSlot(device, 7);
    expect(inView(device, "saved-row")).toHaveLength(15);
  });

  it("B8-L12-023 the focus outline stands on the first row on opening", () => {
    const device = openTwelveLeadDevice();
    record(device);
    touchSlot(device, 7);
    expect(inView(device, "focus-outline")).toHaveLength(1);
    expect(slotPoint(0).x).toBe(87);
  });
});

describe("MonitorB8 12-lead texts in the three languages (B8-L12-007, B8-L12-009, B8-L12-017, B8-L12-024, UI-42)", () => {
  it.each(["en", "cs", "uk"])(
    "B8-L12-009 shows every key, title and label in %s from the catalogue, translated, and no catalogue key",
    (locale) => {
      const device = openTwelveLeadDevice({ locale });
      const translator = createTranslator({ locale, catalogues });
      expect(one(device, "twelve-lead-title")?.textContent).toBe(
        plainText(translator, "device.monitorB8.twelveLead.title.view"),
      );
      expect(one(device, "twelve-lead-name")?.textContent).toBe(
        plainText(translator, "device.monitorB8.twelveLead.field.name"),
      );
      const labels = keyLabels(device);
      expect(labels).toHaveLength(9);
      for (const label of labels) {
        expect(label).not.toContain("device.monitorB8");
      }
      if (locale !== "en") {
        expect(labels[0]).not.toBe("Settings");
        expect(labels[1]).not.toBe("12 Lead Now*");
      }
    },
  );

  it.each(["en", "cs", "uk"])(
    "B8-L12-017 B8-L12-024 every key label of the view fits its key in %s, in at most two lines",
    (locale) => {
      const translator = createTranslator({ locale, catalogues });
      for (const key of ViewKeyLabels) {
        const text = plainText(translator, key);
        const lines = labelLines(text, "button", buttonLabelWidth(158, true));
        expect(lines.length, `${locale} ${key}`).toBeLessThanOrEqual(2);
        for (const line of lines) {
          expect(textWidthPx(line, "button"), `${locale} ${key} ${line}`).toBeLessThanOrEqual(
            buttonLabelWidth(158, true),
          );
        }
      }
    },
  );

  it.each(["en", "cs", "uk"])(
    "B8-L12-012 B8-L12-017 the message, the report text and the field labels fit their places in %s",
    (locale) => {
      const translator = createTranslator({ locale, catalogues });
      for (const key of [
        "device.monitorB8.msg.l12CableOff",
        "device.monitorB8.msg.l12NoCable",
        "device.monitorB8.msg.l12VLeadsOff",
        "device.monitorB8.msg.l12DiagLeadsNeeded",
        "device.monitorB8.msg.l12GenderNotDefined",
        "device.monitorB8.msg.l12CollectingWave",
      ] as const) {
        expect(
          textWidthPx(plainText(translator, key), "message"),
          `${locale} ${key}`,
        ).toBeLessThanOrEqual(472 - 16);
      }
      expect(
        textWidthPx(plainText(translator, "device.monitorB8.twelveLead.reportFilter"), "field"),
      ).toBeLessThanOrEqual(774);
      for (const key of [
        "device.monitorB8.twelveLead.field.gender",
        "device.monitorB8.twelveLead.field.age",
      ] as const) {
        expect(
          textWidthPx(plainText(translator, key), "field"),
          `${locale} ${key}`,
        ).toBeLessThanOrEqual(340 - 6 - 190);
      }
    },
  );

  it("UI-42 the cs and uk catalogues of the 12-lead texts have the keys of en with other texts, and keep the line breaks of en", () => {
    const en = createTranslator({ locale: "en", catalogues });
    for (const locale of ["cs", "uk"]) {
      const translator = createTranslator({ locale, catalogues });
      for (const key of ViewKeyLabels) {
        const english = plainText(en, key);
        const other = plainText(translator, key);
        expect(other.split("\n").length, `${locale} ${key}`).toBe(english.split("\n").length);
        if (english !== "MRN:" && english !== "---" && english !== "View") {
          expect(other, `${locale} ${key}`).not.toBe(english);
        }
      }
    }
  });
});
