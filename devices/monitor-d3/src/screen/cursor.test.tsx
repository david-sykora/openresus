import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { press, runningOn, tap, turn } from "../machine/ui.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import {
  FULL,
  HIGH,
  allByTestId,
  boxOfRect,
  byTestId,
  outerBoxOfStroked,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { profileWith } from "../machine/ui.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A rendered running device. */
function shown(
  position: "monitor" | "manual" | "pacer" | "aed",
  patch: Parameters<typeof profileWith>[0] = {},
): RenderedScreen {
  return renderRig(runningOn(position, patch));
}

/** Turns the knob and draws again. */
function step(screen: RenderedScreen, detents: number): void {
  turn(screen.rig, detents);
  screen.refresh();
}

/** Presses a key and draws again. */
function key(screen: RenderedScreen, id: Parameters<typeof tap>[1]): void {
  tap(screen.rig, id);
  screen.refresh();
}

/** The outer box of the cursor outline. */
function outlineOf(screen: RenderedScreen): ReturnType<typeof outerBoxOfStroked> {
  return outerBoxOfStroked(byTestId(screen.root, "cursor-outline"));
}

describe("MonitorD3 cursor looks", () => {
  it("D3-SCR-059 the cursor is a 2 px outline in focus on the edges of the focus box with a 1 px line in focusInner just inside it", () => {
    const screen = shown("monitor");
    const outline = byTestId(screen.root, "cursor-outline");
    expect(outline.getAttribute("stroke")).toBe(FULL.focus);
    expect(outline.getAttribute("stroke-width")).toBe("2");
    expect(outlineOf(screen)).toEqual({ left: 4, top: 1, right: 72, bottom: 21 });
    const inner = byTestId(screen.root, "cursor-inner");
    expect(inner.getAttribute("stroke")).toBe(FULL.focusInner);
    expect(inner.getAttribute("stroke-width")).toBe("1");
    expect(outerBoxOfStroked(inner)).toEqual({ left: 6, top: 3, right: 70, bottom: 19 });
  });

  it("D3-SCR-059 the element's content is unchanged: the category text is drawn as without the cursor, at most one element has the cursor", () => {
    const screen = shown("monitor");
    expect(byTestId(screen.root, "category").textContent).toBe("Adu");
    expect(allByTestId(screen.root, "cursor")).toHaveLength(1);
    step(screen, 1);
    expect(allByTestId(screen.root, "cursor")).toHaveLength(1);
    expect(byTestId(screen.root, "category").textContent).toBe("Adu");
  });

  it("D3-SCR-059 the cursor uses the tokens of the palette in force: black on white in high contrast", () => {
    const screen = shown("monitor");
    screen.send({
      type: "trainee.settingsChanged",
      settings: { ...screen.rig.snapshot().context.traineeSettings, highContrast: true },
    });
    expect(byTestId(screen.root, "cursor-outline").getAttribute("stroke")).toBe(HIGH.focus);
    expect(byTestId(screen.root, "cursor-inner").getAttribute("stroke")).toBe(HIGH.focusInner);
  });

  it("D3-SCR-060 the cursor moves over the focus boxes: category, date and time, the ECG1 slots and a block inset 1 px", () => {
    const screen = shown("monitor");
    const boxes: ReturnType<typeof outlineOf>[] = [];
    for (let count = 0; count < 6; count += 1) {
      boxes.push(outlineOf(screen));
      step(screen, 1);
    }
    expect(boxes).toEqual([
      { left: 4, top: 1, right: 72, bottom: 21 },
      { left: 1, top: 23, right: 156, bottom: 44 },
      { left: 2, top: 49, right: 73, bottom: 74 },
      { left: 85, top: 49, right: 144, bottom: 74 },
      { left: 180, top: 49, right: 259, bottom: 74 },
      { left: 536, top: 48, right: 798, bottom: 138 },
    ]);
  });

  it("D3-SCR-060 D3-SCR-062 the cursor home is drawn in each mode: Manual Defib on the ECG1 lead slot and AED on the gain slot", () => {
    expect(outlineOf(shown("manual"))).toEqual({ left: 2, top: 49, right: 73, bottom: 74 });
    expect(outlineOf(shown("aed"))).toEqual({ left: 85, top: 49, right: 144, bottom: 74 });
  });

  it("D3-SCR-050 OQ-2421 OQ-2468 the cursor on a pacer field is a filled box in pacerFocusFill with a 1 px outline in pacerFocusEdge instead of the cursor outline", () => {
    const screen = shown("pacer");
    const fill = byTestId(screen.root, "cursor-pacer-fill");
    expect(fill.getAttribute("fill")).toBe(FULL.pacerFocusFill);
    expect(allByTestId(screen.root, "cursor-outline")).toHaveLength(0);
    expect(boxOfRect(fill)).toEqual({ left: 532, top: 351, right: 620, bottom: 412 });
    expect(byTestId(screen.root, "cursor-pacer-edge").getAttribute("stroke")).toBe(
      FULL.pacerFocusEdge,
    );
  });

  it("D3-SCR-063 MN02 in edit the box is filled focusEditFill with the shown value in focusEditText and the outline stays; a detent shows the other value", () => {
    const screen = shown("monitor");
    press(screen.rig);
    screen.refresh();
    const fill = byTestId(screen.root, "cursor-edit-fill");
    expect(fill.getAttribute("fill")).toBe(FULL.focusEditFill);
    expect(boxOfRect(fill)).toEqual({ left: 4, top: 1, right: 72, bottom: 21 });
    const text = byTestId(screen.root, "cursor-edit-text");
    expect(text.getAttribute("fill")).toBe(FULL.focusEditText);
    expect(text.textContent).toBe("Adu");
    expect(allByTestId(screen.root, "cursor-outline")).toHaveLength(1);
    step(screen, 1);
    expect(byTestId(screen.root, "cursor-edit-text").textContent).toBe("Ped");
    press(screen.rig);
    screen.refresh();
    expect(allByTestId(screen.root, "cursor-edit-fill")).toHaveLength(0);
    expect(byTestId(screen.root, "category").textContent).toBe("Ped");
  });

  it("D3-SCR-063 the edit text of the category is centred on x 37 like the category and follows the language of the screen", () => {
    const rig = runningOn("monitor", { language: "cs" });
    const screen = renderRig(rig, "cs");
    press(rig);
    screen.refresh();
    expect(byTestId(screen.root, "cursor-edit-text").getAttribute("x")).toBe("37");
  });
});

describe("MonitorD3 cursor hidden", () => {
  it("D3-SCR-066 the cursor is not drawn while a panel is open and returns when it closes", () => {
    const screen = shown("monitor");
    step(screen, 2);
    key(screen, "menu");
    expect(allByTestId(screen.root, "cursor")).toHaveLength(0);
    key(screen, "menu");
    expect(outlineOf(screen)).toEqual({ left: 2, top: 49, right: 73, bottom: 74 });
  });

  it("D3-SCR-083 D3-SCR-066 the cursor is not drawn while a dialog is open", () => {
    const rig = runningOn("monitor", { therapyAccess: "confirmed" });
    const screen = renderRig(rig);
    screen.send({ type: "modeKnob.turn", position: "manual" });
    expect(allByTestId(screen.root, "cursor")).toHaveLength(0);
    tap(rig, "soft3");
    screen.refresh();
    expect(allByTestId(screen.root, "cursor")).toHaveLength(1);
  });

  it("D3-SCR-083 the cursor is not drawn while the depleted battery dialog shows", () => {
    const rig: MachineRig = runningOn("monitor");
    const screen = renderRig(rig);
    screen.send({ type: "server.setMains", on: false, source: "instructor" });
    screen.send({ type: "server.setBattery", level: 1, source: "instructor" });
    expect(allByTestId(screen.root, "dialog")).toHaveLength(1);
    expect(allByTestId(screen.root, "cursor")).toHaveLength(0);
  });
});
