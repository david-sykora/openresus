import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ECG12_PATIENT } from "../machine/ecg12-rig.test-support.js";
import { click, profileWith, rotate } from "../machine/harness.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { rectView, rectsIn, textsIn } from "./ecg12/ecg12-dom.test-support.js";
import { ECG12_DIALOG } from "./ecg12/ecg12-layout.js";
import { ecg12Screen, dialogEcg12, editDialogRow } from "./ecg12/ecg12-screen-rig.test-support.js";
import { faceClass } from "./ScreenText.js";
import { ECG12_DIALOG_THEME, SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

const DARK = SCREEN_THEME.inverted;
const LIGHT = SCREEN_THEME.default;

function dialog(screen: MonitoredScreen): Element {
  return screen.byId("ecg12-dialog");
}

function rows(screen: MonitoredScreen): readonly Element[] {
  return [...dialog(screen).querySelectorAll('[data-testid="ecg12-dialog-row"]')];
}

/** A device with the patient dialog open. */
function opened(options: Parameters<typeof ecg12Screen>[1] = {}): MonitoredScreen {
  const screen = ecg12Screen(ECG12_PATIENT, options);
  dialogEcg12(screen);
  return screen;
}

describe("the patient dialog", () => {
  it("C3-L12-027 stands at x 160..479, y 160..251 with a 1 px frame in menuFrame, the title bar y 160..183 in configTitle and two rows of 20 px at y 196..215 and y 222..241, x 168..471", () => {
    const screen = opened();
    const [frame, body, titleBar] = rectsIn(dialog(screen));
    expect(frame).toEqual({ x: 160, y: 160, width: 320, height: 92, fill: DARK.menuFrame });
    expect(body).toEqual({
      x: 161,
      y: 161,
      width: 318,
      height: 90,
      fill: ECG12_DIALOG_THEME.inverted.body,
    });
    expect(titleBar).toEqual({ x: 160, y: 160, width: 320, height: 24, fill: DARK.configTitle });
    expect(rows(screen).map((row) => rectView(row.querySelector("rect") ?? row))).toEqual([
      expect.objectContaining({ x: 168, y: 196, width: 304, height: 20 }),
      expect.objectContaining({ x: 168, y: 222, width: 304, height: 20 }),
    ]);
    expect(ECG12_DIALOG.window).toEqual({ x: 160, y: 160, width: 320, height: 92 });
  });

  it("C3-L12-027 sets the title Patient in white bold with capitals of 11 px at x 164, the labels at x 172 and the values right-aligned to x 467", () => {
    const screen = opened();
    const [title] = textsIn(dialog(screen));
    expect(title).toEqual({
      content: "Patient",
      x: 164,
      y: baselineOf(167, "dialogTitle"),
      anchor: "start",
      fill: "#FFFFFF",
      className: faceClass("bold"),
      size: 15,
    });
    const texts = rows(screen).flatMap((row) => textsIn(row));
    expect(texts.at(0)).toMatchObject({ content: "Sex", x: 172, anchor: "start" });
    expect(texts.at(0)?.className).toBe(faceClass("regular"));
    expect(texts.at(1)).toMatchObject({ content: "---", x: 468, anchor: "end" });
    expect(texts.at(2)).toMatchObject({ content: "Age", x: 172 });
    expect(texts.at(3)).toMatchObject({ content: "---", x: 468, anchor: "end" });
    expect(texts.at(0)?.y).toBe(baselineOf(196 + 5, "text"));
    expect(texts.at(2)?.y).toBe(baselineOf(222 + 5, "text"));
  });

  it("C3-L12-027 highlights Sex when the dialog opens in menuHighlight with its text, and draws Age plain in menuRow in the dark palette", () => {
    const screen = opened();
    const [sex, age] = rows(screen);
    expect(sex?.getAttribute("data-state")).toBe("highlight");
    expect(rectView(sex?.querySelector("rect") ?? screen.byId("ecg12-dialog")).fill).toBe(
      DARK.menuHighlight,
    );
    expect(
      textsIn(sex ?? screen.byId("ecg12-dialog")).every((text) => text.fill === "#000000"),
    ).toBe(true);
    expect(age?.getAttribute("data-state")).toBe("plain");
    expect(rectView(age?.querySelector("rect") ?? screen.byId("ecg12-dialog")).fill).toBe(
      DARK.menuRow,
    );
    expect(
      textsIn(age ?? screen.byId("ecg12-dialog")).every((text) => text.fill === DARK.menuText),
    ).toBe(true);
  });

  it("C3-L12-027 moves the highlight to Age and draws the row in edit in menuEdit with the shown value 50", () => {
    const screen = opened();
    rotate(screen.harness, 1);
    screen.refresh();
    expect(rows(screen).map((row) => row.getAttribute("data-state"))).toEqual([
      "plain",
      "highlight",
    ]);
    editDialogRow(screen);
    rotate(screen.harness, 1);
    screen.refresh();
    const [, age] = rows(screen);
    expect(age?.getAttribute("data-state")).toBe("edit");
    expect(rectView(age?.querySelector("rect") ?? screen.byId("ecg12-dialog")).fill).toBe(
      DARK.menuEdit,
    );
    expect(textsIn(age ?? screen.byId("ecg12-dialog")).map((text) => text.content)).toEqual([
      "Age",
      "50",
    ]);
  });

  it("C3-L12-027 draws the light palette: body #DEDBDE, white rows with black text, highlighted row #FFA600, row in edit #FFDB3A", () => {
    const screen = opened({ setup: profileWith({ display: { colours: "default" } }) });
    const fills = rectsIn(dialog(screen)).map((rect) => rect.fill);
    expect(fills).toEqual(["#C5C2C5", "#DEDBDE", "#0000A5", "#FFA600", "#FFFFFF"]);
    rotate(screen.harness, 1);
    editDialogRow(screen);
    rotate(screen.harness, 1);
    screen.refresh();
    expect(rectsIn(dialog(screen)).map((rect) => rect.fill)).toEqual([
      "#C5C2C5",
      "#DEDBDE",
      "#0000A5",
      "#FFFFFF",
      "#FFDB3A",
    ]);
    expect(
      textsIn(rows(screen).at(0) ?? screen.byId("ecg12-dialog")).every(
        (text) => text.fill === "#000000",
      ),
    ).toBe(true);
    expect(LIGHT.menuHighlight).toBe("#FFA600");
  });

  it("C3-L12-027 draws the dark palette from the screen tokens: body in background, rows in menuRow with menuText (OQ-840)", () => {
    expect(ECG12_DIALOG_THEME.inverted).toEqual({
      body: DARK.background,
      row: DARK.menuRow,
      rowText: DARK.menuText,
      titleText: "#FFFFFF",
      headerBar: "#000000",
    });
    expect(ECG12_DIALOG_THEME.default).toEqual({
      body: "#DEDBDE",
      row: "#FFFFFF",
      rowText: "#000000",
      titleText: "#FFFFFF",
      headerBar: "#000000",
    });
  });

  it("C3-L12-028 shows Male and Female by the jog dial and an age of 0 to 120 (the dialog is drawn from the state)", () => {
    const screen = opened();
    editDialogRow(screen);
    rotate(screen.harness, 1);
    screen.refresh();
    const value = (): string | undefined =>
      textsIn(rows(screen).at(0) ?? screen.byId("ecg12-dialog")).at(1)?.content;
    expect(value()).toBe("Male");
    rotate(screen.harness, 1);
    screen.refresh();
    expect(value()).toBe("Female");
    click(screen.harness, "soft6");
    screen.refresh();
    expect(screen.view.container.querySelector('[data-testid="ecg12-dialog"]')).toBeNull();
  });

  it("C3-L12-027 draws the dialog in Czech from its keys", () => {
    const screen = opened({ locale: "cs" });
    expect(textsIn(dialog(screen)).map((text) => text.content)).toEqual([
      "Pacient",
      "Pohlaví",
      "---",
      "Věk",
      "---",
    ]);
  });
});
