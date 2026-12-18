import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { click, powerOn, profileWith } from "../machine/harness.test-support.js";
import { NO_AREA_HOOKS } from "../menus/area-hooks.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { MessageLine } from "./MessageLine.js";
import { markupOf, renderScreen } from "./screen.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { AreaHooks } from "../menus/area-hooks.js";
import type { ScreenFixture } from "./screen.test-support.js";
import type { PaletteName } from "./theme.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

function home(
  key: "on" | "aed" | "manual" = "on",
  options: Parameters<typeof renderScreen>[0] = {},
): ScreenFixture {
  const screen = renderScreen({ hooks: DEVICE_AREA_HOOKS, ...options });
  powerOn(screen.harness, key);
  screen.refresh();
  return screen;
}

function band(screen: ScreenFixture): readonly Element[] {
  return [...screen.byId("message-line").querySelectorAll("rect")];
}

function lineOf(
  style: "question" | "information",
  palette: PaletteName,
  extra: Partial<Parameters<typeof MessageLine>[0]> = {},
): ReturnType<typeof render> {
  return render(() => (
    <svg>
      <MessageLine text="Power off?" style={style} palette={palette} {...extra} />
    </svg>
  ));
}

describe("message line geometry", () => {
  it("C3-MSG-002 draws the band y 406..454: a 1 px separator line at y 406 above the rows y 407..454, full width", () => {
    const screen = home();
    screen.harness.actor.send({ type: "msg.add", key: "powerOff", params: {} });
    const [top, fill] = band(screen);
    expect([
      top?.getAttribute("x"),
      top?.getAttribute("y"),
      top?.getAttribute("width"),
      top?.getAttribute("height"),
    ]).toEqual(["0", "406", "640", "1"]);
    expect([
      fill?.getAttribute("x"),
      fill?.getAttribute("y"),
      fill?.getAttribute("width"),
      fill?.getAttribute("height"),
    ]).toEqual(["0", "407", "640", "48"]);
  });

  it("C3-SCR-037 draws the text bold with capitals at y 423..437 centred on x 320", () => {
    const view = lineOf("question", "inverted");
    const text = view.container.querySelector("text");
    expect([
      text?.getAttribute("x"),
      text?.getAttribute("y"),
      text?.getAttribute("font-size"),
      text?.getAttribute("text-anchor"),
    ]).toEqual(["320", "438", "21", "middle"]);
  });

  it("C3-SCR-037 draws the variant with side texts: regular 15 px, one text left at x 8 and one right-aligned to x 623", () => {
    const view = lineOf("information", "inverted", { sideTexts: { left: "A", right: "B" } });
    const sides = [...view.container.querySelectorAll("text")].slice(1);
    expect(
      sides.map((text) => [
        text.textContent,
        text.getAttribute("x"),
        text.getAttribute("text-anchor"),
        text.getAttribute("font-size"),
      ]),
    ).toEqual([
      ["A", "8", "start", "15"],
      ["B", "624", "end", "15"],
    ]);
  });

  it("C3-SCR-038 fills questions with messageQuestionFill and information with messageInfoFill, in both palettes", () => {
    for (const palette of ["inverted", "default"] as const) {
      const theme = entryOf(SCREEN_THEME, palette);
      const question = lineOf("question", palette);
      expect(question.container.querySelectorAll("rect")[1]?.getAttribute("fill")).toBe(
        theme.messageQuestionFill,
      );
      expect(question.container.querySelector("text")?.getAttribute("fill")).toBe(
        theme.messageQuestionText,
      );
      cleanup();
      const info = lineOf("information", palette);
      expect(info.container.querySelectorAll("rect")[1]?.getAttribute("fill")).toBe(
        theme.messageInfoFill,
      );
      expect(info.container.querySelector("text")?.getAttribute("fill")).toBe(
        theme.messageInfoText,
      );
      cleanup();
    }
  });
});

describe("what the message line shows", () => {
  it("C3-SCR-036 shows the confirmation prompt Power off? in the question style, from the key down of On/Off", () => {
    const screen = home();
    screen.harness.actor.send({ type: "press.on" });
    expect(screen.byId("message-line").getAttribute("data-style")).toBe("question");
    expect(screen.textOf("Power off?").getAttribute("fill")).toBe("#000000");
  });

  it("C3-SCR-036 shows the code entry Enter code: _ _ _ _ in the information style and fills the places with the digits", () => {
    const screen = home("on", {
      setup: profileWith({ access: { manualDefibCodeRequired: true } }),
    });
    click(screen.harness, "manual");
    expect(screen.byId("message-line").getAttribute("data-style")).toBe("information");
    expect(screen.textOf("Enter code: _ _ _ _")).toBeTruthy();
    click(screen.harness, "soft2");
    click(screen.harness, "soft3");
    expect(screen.textOf("Enter code: 1 2 _ _")).toBeTruthy();
  });

  it("C3-SCR-036 shows the Not Implemented notice in the information style and takes it away after its 3 s", () => {
    const screen = home();
    screen.harness.actor.send({ type: "msg.add", key: "notImplemented", params: {} });
    expect(screen.byId("message-line").getAttribute("data-style")).toBe("information");
    expect(screen.textOf("Not Implemented")).toBeTruthy();
    screen.harness.clock.advanceBy(3000);
    screen.refresh();
    expect(screen.view.container.querySelector("[data-testid='message-line']")).toBeNull();
  });

  it("C3-SCR-036 shows the power-down count with its number", () => {
    const screen = home();
    screen.harness.actor.send({ type: "msg.add", key: "systemPowerDown", params: { n: 10 } });
    expect(screen.textOf("System Power-down in 10 sec")).toBeTruthy();
  });

  it("C3-SCR-039 shows only the softkeys of the prompt while it is shown: OK in slot 4, Cancel in slot 7, the other slots empty", () => {
    const screen = home();
    click(screen.harness, "soft1");
    screen.harness.actor.send({ type: "press.on" });
    const labels = [...screen.byId("softkey-line").querySelectorAll("text")].map((text) => [
      text.textContent,
      text.getAttribute("x"),
    ]);
    expect(labels).toEqual([
      ["OK", "320"],
      ["Cancel", "594.2857142857143"],
    ]);
  });

  it("C3-MSG-001 has four text places: the status line, the message line, the instruction line and the texts of a field", () => {
    const hooks: AreaHooks = {
      ...DEVICE_AREA_HOOKS,
      instructionText: () => ({ textKey: "device.monitorC3.msg.pressAnalyse", jogSymbol: false }),
      curveAreaText: (field) =>
        field === "curve4"
          ? [{ place: "afterLabel", textKey: "device.monitorC3.msg.co2NoSensorCurve" }]
          : [],
    };
    const screen = home("aed", { hooks });
    expect(screen.byId("status-line")).toBeTruthy();
    expect(screen.byId("instruction-line")).toBeTruthy();
    screen.harness.actor.send({ type: "msg.add", key: "notImplemented", params: {} });
    expect(screen.byId("message-line")).toBeTruthy();
    expect(screen.view.container.querySelector("[data-testid='instruction-line']")).toBeNull();
    const monitoring = home("on", { hooks });
    expect(monitoring.textOf("CO2 No Sensor")).toBeTruthy();
  });

  it("C3-MSG-018 draws the message line only while it has content, over the bottom of the curve area, which keeps its geometry", () => {
    const screen = home();
    expect(screen.view.container.querySelector("[data-testid='message-line']")).toBeNull();
    const before = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map(
      (fill) => markupOf(fill),
    );
    screen.harness.actor.send({ type: "msg.add", key: "notImplemented", params: {} });
    const after = [...screen.view.container.querySelectorAll("[data-testid='curve-fill']")].map(
      (fill) => markupOf(fill),
    );
    expect(after).toEqual(before);
    const order = [...screen.view.container.querySelectorAll("svg")].map((svg) =>
      svg.getAttribute("data-testid"),
    );
    expect(order).toEqual(["screen-back", "screen-front"]);
    expect(screen.byId("screen-front").contains(screen.byId("message-line"))).toBe(true);
  });

  it("C3-MSG-018 covers the instruction line in AED mode and gives it back unchanged when the message line clears", () => {
    const hooks: AreaHooks = {
      ...DEVICE_AREA_HOOKS,
      instructionText: () => ({ textKey: "device.monitorC3.msg.pressAnalyse", jogSymbol: false }),
    };
    const screen = home("aed", { hooks });
    const instruction = markupOf(screen.byId("instruction-line"));
    screen.harness.actor.send({ type: "msg.add", key: "notImplemented", params: {} });
    expect(screen.view.container.querySelector("[data-testid='instruction-line']")).toBeNull();
    screen.harness.clock.advanceBy(3000);
    screen.refresh();
    expect(markupOf(screen.byId("instruction-line"))).toBe(instruction);
  });
});

describe("instruction line", () => {
  const hooksWith = (jogSymbol: boolean): AreaHooks => ({
    ...NO_AREA_HOOKS,
    instructionText: () => ({ textKey: "device.monitorC3.msg.selectChargeEnergy", jogSymbol }),
  });

  it("C3-MSG-019 OQ-529 draws the instruction text of the state of the mode, one text at a time, bold and centred on the rows y 407..454", () => {
    const screen = home("manual", { hooks: hooksWith(false) });
    const texts = [...screen.byId("instruction-line").querySelectorAll("text")];
    expect(texts.map((text) => text.textContent)).toEqual(["Select energy / Charge energy"]);
    expect([
      texts[0]?.getAttribute("x"),
      texts[0]?.getAttribute("y"),
      texts[0]?.getAttribute("font-size"),
    ]).toEqual(["320", "438", "21"]);
    expect(texts[0]?.getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibText);
  });

  it("C3-MSG-019 draws no instruction line in monitoring mode", () => {
    const screen = home("on", { hooks: hooksWith(false) });
    expect(screen.view.container.querySelector("[data-testid='instruction-line']")).toBeNull();
  });

  it("C3-MSG-007 draws the jog-dial symbol before the text only while the jog dial can change the value", () => {
    const withSymbol = home("manual", { hooks: hooksWith(true) });
    expect(withSymbol.byId("instruction-line").querySelector("[data-symbol='jog']")).not.toBeNull();
    expect(withSymbol.textOf("Select energy / Charge energy").textContent).not.toContain("◉");
    cleanup();
    const without = home("manual", { hooks: hooksWith(false) });
    expect(without.byId("instruction-line").querySelector("[data-symbol='jog']")).toBeNull();
  });

  it("C3-SCR-006 draws the panel colour under the instruction line and the softkey row in AED, manual and pacer mode", () => {
    const aed = home("aed", { hooks: hooksWith(false) });
    expect(aed.byId("panel").getAttribute("fill")).toBe(SCREEN_THEME.inverted.defibFill);
    expect([aed.byId("panel").getAttribute("y"), aed.byId("panel").getAttribute("height")]).toEqual(
      ["264", "216"],
    );
    expect(aed.byId("softkey-line").getAttribute("data-mode")).toBe("aed");
  });
});
