import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { detents, pacerRig, pressKnob } from "../machine/pacer-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import {
  FULL,
  HIGH,
  allByTestId,
  boxOfRect,
  byTestId,
  numberAttribute,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { PacerRigOptions } from "../machine/pacer-rig.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A rendered Pacer mode screen. */
function render(options: PacerRigOptions = {}): RenderedScreen {
  return renderRig(pacerRig(options));
}

/** Turns the knob by detents and draws the result. */
function turn(screen: RenderedScreen, count: number, direction: 1 | -1 = 1): void {
  detents(screen.rig, count, direction);
  screen.refresh();
}

/** Presses the knob and draws the result. */
function press(screen: RenderedScreen): void {
  pressKnob(screen.rig);
  screen.refresh();
}

/** The cursor of a pacer field: the box, the colour of the fill and the text over it. */
interface PacerCursor {
  readonly box: ReturnType<typeof boxOfRect>;
  readonly fill: string;
  readonly text: Element;
}

/** The cursor box, its text and the colour of the fill, when a pacer field has the cursor. */
function pacerCursor(root: Element): PacerCursor {
  const fill = byTestId(root, "cursor-pacer-fill");
  return {
    box: boxOfRect(fill),
    fill: fill.getAttribute("fill") ?? "",
    text: byTestId(root, "cursor-pacer-text"),
  };
}

describe("MonitorD3 pacer fields: focus and edit look", () => {
  it("D3-PAC-019 D3-SCR-050 on entry the cursor is the filled box of 89 x 62 px around the rate digits with a 1 px outline in pacerFocusEdge, the digits in pacerFocusText and no cursor outline", () => {
    const { root } = render();
    const cursor = pacerCursor(root);
    expect(cursor.box).toEqual({ left: 532, top: 351, right: 620, bottom: 412 });
    expect(cursor.fill).toBe(FULL.pacerFocusFill);
    expect(cursor.text.textContent).toBe("70");
    expect(cursor.text.getAttribute("fill")).toBe(FULL.pacerFocusText);
    expect(numberAttribute(cursor.text, "x")).toBe(597);
    expect(cursor.text.getAttribute("text-anchor")).toBe("end");
    expect(allByTestId(root, "cursor-outline")).toHaveLength(0);
    const edge = byTestId(root, "cursor-pacer-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.pacerFocusEdge);
    expect(edge.getAttribute("stroke-width")).toBe("1");
    // The stroke is centred 0.5 px inside the box, so its outer edge is the edge of the box.
    expect(["x", "y", "width", "height"].map((name) => numberAttribute(edge, name))).toEqual([
      532.5, 351.5, 88, 61,
    ]);
  });

  it("D3-PAC-018 D3-PAC-019 the focus moves clockwise from the mode to the rate and the output, each a filled box with its own text in white", () => {
    const screen = render();
    turn(screen, 1, -1);
    let cursor = pacerCursor(screen.root);
    expect(cursor.box).toEqual({ left: 31, top: 313, right: 232, bottom: 338 });
    expect(cursor.text.textContent).toBe("Demand Mode");
    expect(cursor.text.getAttribute("text-anchor")).toBe("start");
    expect(numberAttribute(cursor.text, "x")).toBe(37);
    turn(screen, 2);
    cursor = pacerCursor(screen.root);
    expect(cursor.box).toEqual({ left: 666, top: 351, right: 754, bottom: 412 });
    expect(cursor.text.textContent).toBe("30");
    expect(numberAttribute(cursor.text, "x")).toBe(733);
    expect(cursor.text.getAttribute("fill")).toBe(FULL.pacerFocusText);
  });

  it("D3-PAC-019 the labels and units outside the box keep their colours while a field has the cursor", () => {
    const { root } = render();
    for (const label of allByTestId(root, "window-text-pacerLabel")) {
      expect(label.getAttribute("fill")).toBe(FULL.therapyLabel);
    }
  });

  it("D3-PAC-019 with the cursor on no pacer field there is no filled box: the focus on the next block draws the outline", () => {
    const screen = render();
    turn(screen, 2);
    expect(allByTestId(screen.root, "cursor-pacer-fill")).toHaveLength(0);
    expect(allByTestId(screen.root, "cursor-pacer-text")).toHaveLength(0);
    expect(allByTestId(screen.root, "cursor-outline")).toHaveLength(1);
  });

  it("D3-PAC-019 D3-PAC-020 the edit state of the rate looks the same as the focus, and each detent shows the new digits at once", () => {
    const screen = render();
    press(screen);
    expect(byTestId(screen.root, "cursor").getAttribute("data-editing")).toBe("true");
    let cursor = pacerCursor(screen.root);
    expect(cursor.box).toEqual({ left: 532, top: 351, right: 620, bottom: 412 });
    expect(cursor.fill).toBe(FULL.pacerFocusFill);
    turn(screen, 2);
    cursor = pacerCursor(screen.root);
    expect(cursor.text.textContent).toBe("80");
    expect(allByTestId(screen.root, "window-text-pacerValue")[0]?.textContent).toBe("80");
  });

  it("D3-PAC-019 D3-PAC-022 the edit of the output shows the output digits with the step of the profile", () => {
    const screen = render({ pacer: { outputStep: 2 } });
    turn(screen, 1);
    press(screen);
    turn(screen, 3);
    expect(pacerCursor(screen.root).text.textContent).toBe("36");
    expect(pacerCursor(screen.root).box).toEqual({ left: 666, top: 351, right: 754, bottom: 412 });
  });

  it("D3-PAC-023 the edit of the mode shows the other mode at each detent while the window keeps the confirmed mode, and a press confirms it", () => {
    const screen = render();
    turn(screen, 1, -1);
    press(screen);
    expect(pacerCursor(screen.root).text.textContent).toBe("Demand Mode");
    turn(screen, 1);
    expect(pacerCursor(screen.root).text.textContent).toBe("Fixed Mode");
    expect(allByTestId(screen.root, "window-text-pacerLabel")[0]?.textContent).toBe("Demand Mode");
    turn(screen, 1);
    expect(pacerCursor(screen.root).text.textContent).toBe("Demand Mode");
    turn(screen, 1);
    press(screen);
    expect(pacerCursor(screen.root).text.textContent).toBe("Fixed Mode");
    expect(allByTestId(screen.root, "window-text-pacerLabel")[0]?.textContent).toBe("Fixed Mode");
  });

  it("D3-PAC-023 D3-SCR-064 a soft key discards the shown mode: the cursor text goes back to the confirmed mode", () => {
    const screen = render();
    turn(screen, 1, -1);
    press(screen);
    turn(screen, 1);
    expect(pacerCursor(screen.root).text.textContent).toBe("Fixed Mode");
    screen.send({ type: "press.soft1" });
    expect(pacerCursor(screen.root).text.textContent).toBe("Demand Mode");
  });

  it("D3-PAC-019 in high contrast the box is black with white digits and the digits of the window black", () => {
    const screen = render();
    const settings = screen.rig.snapshot().context.traineeSettings;
    screen.send({
      type: "trainee.settingsChanged",
      settings: { ...settings, highContrast: true },
    });
    const cursor = pacerCursor(screen.root);
    expect(cursor.fill).toBe(HIGH.pacerFocusFill);
    expect(HIGH.pacerFocusFill).toBe("#000000");
    expect(cursor.text.getAttribute("fill")).toBe(HIGH.pacerFocusText);
    expect(HIGH.pacerFocusText).toBe("#FFFFFF");
    expect(byTestId(screen.root, "cursor-pacer-edge").getAttribute("stroke")).toBe("#FFFFFF");
  });

  it("D3-PAC-019 the box and its digits show the extreme values: 30 and 210 right-aligned at x 597, 0 and 200 in the output box", () => {
    const low = render({ pacer: { rate: 30, output: 0 } });
    expect(pacerCursor(low.root).text.textContent).toBe("30");
    turn(low, 1);
    expect(pacerCursor(low.root).text.textContent).toBe("0");
    cleanup();
    const high = render({ pacer: { rate: 210, output: 200 } });
    expect(pacerCursor(high.root).text.textContent).toBe("210");
    expect(numberAttribute(pacerCursor(high.root).text, "x")).toBe(597);
    turn(high, 1);
    expect(pacerCursor(high.root).text.textContent).toBe("200");
    expect(pacerCursor(high.root).box).toEqual({ left: 666, top: 351, right: 754, bottom: 412 });
  });
});
