import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { manualRig, tapKey } from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { FULL, allByTestId, byTestId } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

describe("MonitorD3 Manual Defib soft-key labels", () => {
  it("D3-MAN-056 D3-SCR-055 ready: only Enter Sync, in the sync style (cream fill)", () => {
    const { root } = renderRig(manualRig());
    const fills = allByTestId(root, "soft-label-fill");
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toEqual([
      "Enter Sync",
    ]);
    expect(fills.map((fill) => fill.getAttribute("fill"))).toEqual([FULL.softKeySyncFill]);
    expect(byTestId(root, "soft-label-text").getAttribute("fill")).toBe(FULL.softKeySyncText);
  });

  it("D3-MAN-056 charging: Disarm in the default style and Enter Sync in the sync style", () => {
    const rig = manualRig();
    const { root, advance } = renderRig(rig);
    tapKey(rig, "charge");
    advance(500);
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toEqual([
      "Disarm",
      "Enter Sync",
    ]);
    expect(allByTestId(root, "soft-label-fill").map((fill) => fill.getAttribute("fill"))).toEqual([
      FULL.softKeyFill,
      FULL.softKeySyncFill,
    ]);
  });

  it("D3-SYN-004 D3-SYN-006 sync on: Exit Sync in the sync style and Alarm Reset in the default style", () => {
    const rig = manualRig();
    const { root, send } = renderRig(rig);
    send({ type: "sync.enter" });
    send({ type: "sync.confirm" });
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toEqual([
      "Exit Sync",
      "Alarm Reset",
    ]);
    expect(allByTestId(root, "soft-label-fill").map((fill) => fill.getAttribute("fill"))).toEqual([
      FULL.softKeySyncFill,
      FULL.softKeyFill,
    ]);
  });

  it("D3-SYN-001 D3-SCR-081 the confirmation dialog: Confirm in the selected style, Cancel in the default style, soft1 blank", () => {
    const rig = manualRig();
    const { root, send } = renderRig(rig);
    send({ type: "press.soft2" });
    send({ type: "release.soft2" });
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toEqual([
      "Confirm",
      "Cancel",
    ]);
    expect(allByTestId(root, "soft-label-fill").map((fill) => fill.getAttribute("fill"))).toEqual([
      FULL.softKeySelectedFill,
      FULL.softKeyFill,
    ]);
  });

  it("D3-MAN-058 Disarm appears in the frame of Charging and goes in the frame of Charge Removed", () => {
    const rig = manualRig();
    const { root, send } = renderRig(rig);
    send({ type: "press.charge" });
    send({ type: "release.charge" });
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toContain(
      "Disarm",
    );
    send({ type: "therapy.disarm" });
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).not.toContain(
      "Disarm",
    );
  });
});
