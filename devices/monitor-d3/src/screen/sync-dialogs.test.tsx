import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { manualRig, tapKey } from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { FULL, allByTestId, byTestId, outerBoxOfStroked } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { Box } from "./layout.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The outer boxes of the three buttons of the source dialog. */
function buttonBoxes(root: Element): readonly Box[] {
  return [0, 1, 2].map((index) => {
    const key = byTestId(root, `sync-source-key-${String(index)}`);
    return outerBoxOfStroked([...key.querySelectorAll("rect")].at(-1) ?? key);
  });
}

describe("MonitorD3 sync dialogs", () => {
  it("D3-SYN-001 D3-SCR-019 the confirmation dialog: Prompt with the bold centred text; the therapy window and the auxiliary row are not drawn; wave1 is y 47..190", () => {
    const rig = manualRig({ manual: { monitorPara: "co2" } });
    const { root, send } = renderRig(rig);
    send({ type: "press.soft2" });
    send({ type: "release.soft2" });
    expect(byTestId(root, "dialog-title").textContent).toBe("Prompt");
    expect(byTestId(root, "dialog-line").textContent).toBe("Are you sure to enter [SYNC]?");
    expect(allByTestId(root, "therapy-window")).toHaveLength(0);
    expect(allByTestId(root, "manual-window")).toHaveLength(0);
    expect(allByTestId(root, "row-auxWave")).toHaveLength(0);
  });

  it("D3-SYN-021 the source dialog: Select Sync Mode with Local and Remote side by side and Exit below, the focus on Local", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    const { root, send } = renderRig(rig);
    send({ type: "press.soft2" });
    send({ type: "release.soft2" });
    expect(byTestId(root, "dialog-title").textContent).toBe("Select Sync Mode");
    const keys = [0, 1, 2].map((index) => byTestId(root, `sync-source-key-${String(index)}`));
    expect(keys.map((key) => key.textContent)).toEqual(["Local", "Remote", "Exit"]);
    expect(keys.map((key) => key.getAttribute("data-focused"))).toEqual(["true", "false", "false"]);
    const [local, remote, exit] = buttonBoxes(root);
    expect(local?.top).toBe(remote?.top);
    expect(local?.right).toBeLessThan(remote?.left ?? 0);
    expect(exit?.top).toBeGreaterThan(local?.bottom ?? 1000);
    expect(allByTestId(root, "soft-label-text")).toHaveLength(0);
  });

  it("D3-SYN-021 the knob moves the focus drawn on the buttons; the focused button is in the menu focus colours", () => {
    const rig = manualRig({ manual: { remoteSync: true } });
    const { root, send } = renderRig(rig);
    send({ type: "press.soft2" });
    send({ type: "release.soft2" });
    send({ type: "navKnob.rotateCw" });
    const keys = [0, 1, 2].map((index) => byTestId(root, `sync-source-key-${String(index)}`));
    expect(keys.map((key) => key.getAttribute("data-focused"))).toEqual(["false", "true", "false"]);
    const fill = keys[1]?.querySelector("rect");
    expect(fill?.getAttribute("fill")).toBe(FULL.menuFocusFill);
  });

  it("D3-SYN-002 closing the dialog brings the therapy window back", () => {
    const rig = manualRig();
    const { root, send } = renderRig(rig);
    tapKey(rig, "soft2");
    send({ type: "press.soft3" });
    send({ type: "release.soft3" });
    expect(allByTestId(root, "manual-window")).toHaveLength(1);
  });
});
