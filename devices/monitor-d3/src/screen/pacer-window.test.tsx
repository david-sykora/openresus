import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { tapKey } from "../machine/manual-rig.test-support.js";
import { detents, pacerRig, showPatient, startPacing } from "../machine/pacer-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import {
  FULL,
  HIGH,
  allByTestId,
  boxOfRect,
  byTestId,
  nthOf,
  numberAttribute,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";
import {
  PACER_MODE_TEXT_X,
  PACER_OUTPUT_UNIT_X,
  PACER_OUTPUT_VALUE_RIGHT,
  PACER_OUTPUT_VALUE_FIT_PX,
  PACER_RATE_UNIT_X,
  PACER_RATE_VALUE_FIT_PX,
  PACER_RATE_VALUE_RIGHT,
  PACER_STATUS_CENTRE_X,
} from "./window-layout.js";

import type { PacerRigOptions } from "../machine/pacer-rig.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A rendered Pacer mode screen. */
function render(
  options: PacerRigOptions = {},
  language: "en" | "cs" | "uk" = "en",
): RenderedScreen {
  return renderRig(pacerRig(options), language);
}

/** The text of the elements with a test id, in document order. */
function textsOf(root: Element, testId: string): readonly string[] {
  return allByTestId(root, testId).map((element) => element.textContent);
}

/** The element of a window text whose content is a given text. */
function textElement(root: Element, testId: string, text: string): Element {
  const found = allByTestId(root, testId).find((element) => element.textContent === text);
  if (found === undefined) {
    throw new Error(`no ${testId} with the text ${text}`);
  }
  return found;
}

describe("MonitorD3 pacer window", () => {
  it("D3-PAC-004 D3-SCR-049 the window is x 0..799 y 307..424 in therapyBg with its bottom 2 px in therapyEdge, and no therapy window or auxiliary row is drawn", () => {
    const { root } = render();
    expect(allByTestId(root, "pacer-window")).toHaveLength(1);
    expect(allByTestId(root, "pacer-contents")).toHaveLength(1);
    expect(allByTestId(root, "aed-window")).toHaveLength(0);
    const fill = byTestId(root, "window-fill");
    expect(boxOfRect(fill)).toEqual({ left: 0, top: 307, right: 799, bottom: 424 });
    expect(fill.getAttribute("fill")).toBe(FULL.therapyBg);
    expect(boxOfRect(byTestId(root, "window-edge"))).toEqual({
      left: 0,
      top: 423,
      right: 799,
      bottom: 424,
    });
    expect(allByTestId(root, "window-text-mode")).toHaveLength(0);
  });

  it("D3-PAC-009 D3-PAC-016 the four fields: the mode at x 37 and the labels and units in therapyLabel, the digits in energy", () => {
    const { root } = render();
    expect(textsOf(root, "window-text-pacerLabel")).toEqual([
      "Demand Mode",
      "Pacer Rate",
      "ppm",
      "Pacer Output",
      "mA",
    ]);
    for (const label of allByTestId(root, "window-text-pacerLabel")) {
      expect(label.getAttribute("fill")).toBe(FULL.therapyLabel);
    }
    const mode = textElement(root, "window-text-pacerLabel", "Demand Mode");
    expect(numberAttribute(mode, "x")).toBe(PACER_MODE_TEXT_X);
    expect(numberAttribute(textElement(root, "window-text-pacerLabel", "Pacer Rate"), "x")).toBe(
      530,
    );
    expect(numberAttribute(textElement(root, "window-text-pacerLabel", "Pacer Output"), "x")).toBe(
      662,
    );
    expect(numberAttribute(textElement(root, "window-text-pacerLabel", "ppm"), "x")).toBe(
      PACER_RATE_UNIT_X,
    );
    expect(numberAttribute(textElement(root, "window-text-pacerLabel", "mA"), "x")).toBe(
      PACER_OUTPUT_UNIT_X,
    );
    expect(textsOf(root, "window-text-pacerValue")).toEqual(["70", "30"]);
    for (const value of allByTestId(root, "window-text-pacerValue")) {
      expect(value.getAttribute("fill")).toBe(FULL.energy);
      expect(value.getAttribute("text-anchor")).toBe("end");
    }
  });

  it("D3-PAC-009 the pacer mode shows Fixed Mode for the profile default Fixed Mode", () => {
    const { root } = render({ pacer: { defaultMode: "fixed" } });
    expect(textsOf(root, "window-text-pacerLabel")[0]).toBe("Fixed Mode");
  });

  it.each([
    [30, 0, "30", "0"],
    [70, 30, "70", "30"],
    [210, 200, "210", "200"],
  ] as const)(
    "D3-PAC-009 D3-PAC-021 D3-PAC-022 OQ-2468 the rate %i ppm and the output %i mA are right-aligned at x 597 and x 733: one, two and three digits",
    (rate, output, rateText, outputText) => {
      const { root } = render({ pacer: { rate, output } });
      const values = allByTestId(root, "window-text-pacerValue");
      expect(values.map((value) => value.textContent)).toEqual([rateText, outputText]);
      expect(numberAttribute(nthOf(values, 0), "x")).toBe(PACER_RATE_VALUE_RIGHT);
      expect(numberAttribute(nthOf(values, 1), "x")).toBe(PACER_OUTPUT_VALUE_RIGHT);
      expect(values.map((value) => value.getAttribute("text-anchor"))).toEqual(["end", "end"]);
    },
  );

  it("D3-PAC-019 OQ-2489 UI-34 three digits wider than their box are narrowed to 63 px (rate) and 65 px (output), in the window and in the focus box, so they stay inside x 532..620 and x 666..754", () => {
    Object.defineProperty(SVGElement.prototype, "getComputedTextLength", {
      configurable: true,
      value: (): number => 84.2 / 0.78,
    });
    try {
      const { root, rig, refresh } = render({ pacer: { rate: 210, output: 200 } });
      const [rate, output] = allByTestId(root, "window-text-pacerValue");
      expect(Number(rate?.getAttribute("textLength"))).toBeCloseTo(
        PACER_RATE_VALUE_FIT_PX / 0.78,
        6,
      );
      expect(Number(output?.getAttribute("textLength"))).toBeCloseTo(
        PACER_OUTPUT_VALUE_FIT_PX / 0.78,
        6,
      );
      expect(Number(byTestId(root, "cursor-pacer-text").getAttribute("textLength"))).toBeCloseTo(
        PACER_RATE_VALUE_FIT_PX / 0.78,
        6,
      );
      detents(rig, 1, 1);
      refresh();
      expect(Number(byTestId(root, "cursor-pacer-text").getAttribute("textLength"))).toBeCloseTo(
        PACER_OUTPUT_VALUE_FIT_PX / 0.78,
        6,
      );
      expect(PACER_RATE_VALUE_RIGHT - PACER_RATE_VALUE_FIT_PX).toBeGreaterThanOrEqual(532);
      expect(PACER_OUTPUT_VALUE_RIGHT - PACER_OUTPUT_VALUE_FIT_PX).toBeGreaterThanOrEqual(666);
    } finally {
      // The stub is only for this test: jsdom has no text measurement of its own.
      Reflect.deleteProperty(SVGElement.prototype, "getComputedTextLength");
    }
  });

  it.each([
    ["Connect Pads Cable", { simulation: { therapyCable: false } }],
    ["Apply Pads", { pads: false }],
    ["Apply ECG Electrodes", { patient: { attachments: { ecgLeads: { set: "none", off: [] } } } }],
  ] as const)(
    "D3-PAC-010 D3-PAC-011 D3-PAC-012 the status %s is centred on x 266 in therapyText",
    (text, options) => {
      const { root } = render(options as PacerRigOptions);
      expect(textsOf(root, "window-text-pacerStatus")).toEqual([text]);
      const status = byTestId(root, "window-text-pacerStatus");
      expect(numberAttribute(status, "x")).toBe(PACER_STATUS_CENTRE_X);
      expect(status.getAttribute("text-anchor")).toBe("middle");
      expect(status.getAttribute("fill")).toBe(FULL.therapyText);
    },
  );

  it("D3-PAC-010 the precedence is cable, then pads, then the cable ECG", () => {
    const { root } = render({
      pads: false,
      simulation: { therapyCable: false },
      patient: { attachments: { ecgLeads: { set: "none", off: [] } } },
    });
    expect(textsOf(root, "window-text-pacerStatus")).toEqual(["Connect Pads Cable"]);
  });

  it("D3-PAC-012 Fixed Mode never shows Apply ECG Electrodes", () => {
    const { root } = render({
      pacer: { defaultMode: "fixed" },
      patient: { attachments: { ecgLeads: { set: "none", off: [] } } },
    });
    expect(allByTestId(root, "window-text-pacerStatus")).toHaveLength(0);
  });

  it("D3-PAC-013 the status is empty while stopped and every start condition is met", () => {
    expect(allByTestId(render().root, "window-text-pacerStatus")).toHaveLength(0);
  });

  it("D3-PAC-014 D3-PAC-015 Pacing while pacing and 4:1 Pacing while 4:1 is held, with the rate digits unchanged", () => {
    const screen = render();
    startPacing(screen.rig);
    screen.refresh();
    expect(textsOf(screen.root, "window-text-pacerStatus")).toEqual(["Pacing"]);
    screen.send({ type: "press.soft2" });
    expect(textsOf(screen.root, "window-text-pacerStatus")).toEqual(["4:1 Pacing"]);
    expect(textsOf(screen.root, "window-text-pacerValue")).toEqual(["70", "30"]);
    screen.send({ type: "release.soft2" });
    expect(textsOf(screen.root, "window-text-pacerStatus")).toEqual(["Pacing"]);
  });

  it("D3-PAC-009 a change of the status reaches the screen in the frame of the change: the pads off while pacing", () => {
    const screen = render();
    startPacing(screen.rig);
    showPatient(screen.rig, { attachments: { pads: false } });
    screen.refresh();
    expect(textsOf(screen.root, "window-text-pacerStatus")).toEqual(["Apply Pads"]);
    showPatient(screen.rig, { attachments: { pads: true } });
    screen.refresh();
    expect(allByTestId(screen.root, "window-text-pacerStatus")).toHaveLength(0);
  });

  it("D3-PAC-016 in high contrast the window is white, the texts and the digits black", () => {
    const screen = render();
    const settings = screen.rig.snapshot().context.traineeSettings;
    screen.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, highContrast: true },
    });
    expect(byTestId(screen.root, "window-fill").getAttribute("fill")).toBe(HIGH.therapyBg);
    expect(HIGH.therapyBg).toBe("#FFFFFF");
    for (const value of allByTestId(screen.root, "window-text-pacerValue")) {
      expect(value.getAttribute("fill")).toBe(HIGH.energy);
      expect(HIGH.energy).toBe("#000000");
    }
    for (const label of allByTestId(screen.root, "window-text-pacerLabel")) {
      expect(label.getAttribute("fill")).toBe(HIGH.therapyLabel);
    }
  });

  it("D3-PAC-017 a menu panel covers the lower screen from y 191: the window and its values are unchanged under it and the same when the panel closes", () => {
    const screen = render({ pacer: { rate: 90, output: 45 } });
    startPacing(screen.rig);
    screen.refresh();
    expect(byTestId(screen.root, "main-area").getAttribute("data-covered-from")).toBeNull();
    tapKey(screen.rig, "menu");
    screen.refresh();
    expect(byTestId(screen.root, "main-area").getAttribute("data-covered-from")).toBe("191");
    expect(textsOf(screen.root, "window-text-pacerValue")).toEqual(["90", "45"]);
    expect(textsOf(screen.root, "window-text-pacerStatus")).toEqual(["Pacing"]);
    tapKey(screen.rig, "menu");
    screen.refresh();
    expect(byTestId(screen.root, "main-area").getAttribute("data-covered-from")).toBeNull();
    expect(textsOf(screen.root, "window-text-pacerValue")).toEqual(["90", "45"]);
  });

  it.each([
    ["cs", ["Režim Demand", "Frekvence", "ppm", "Výstup", "mA"], "Přiložte EKG elektrody"],
    ["uk", ["Режим Demand", "Частота", "ppm", "Вихід", "mA"], "Накладіть ЕКГ-електроди"],
  ] as const)(
    "D3-PAC-009 D3-MSG-011 OQ-2469 the texts of the window in %s: the mode, the labels and the units, and the longest status",
    (language, labels, longest) => {
      const { root } = render(
        { patient: { attachments: { ecgLeads: { set: "none", off: [] } } } },
        language,
      );
      expect(textsOf(root, "window-text-pacerLabel")).toEqual(labels);
      expect(textsOf(root, "window-text-pacerStatus")).toEqual([longest]);
    },
  );
});
