import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { manualRig, tapKey } from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { allByTestId, byTestId, numberAttribute, FULL } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

describe("MonitorD3 charge bar", () => {
  it("D3-MAN-027 the bar is 400 x 25 px at window top + 95, x 195 to 594 centred on x 394.5, an orange fill on a dark track", () => {
    const rig = manualRig({ manual: { monitorPara: "co2" } });
    const { root, advance } = renderRig(rig);
    tapKey(rig, "charge");
    advance(1450);
    const track = byTestId(root, "charge-track");
    expect([
      numberAttribute(track, "x"),
      numberAttribute(track, "y"),
      numberAttribute(track, "width"),
      numberAttribute(track, "height"),
    ]).toEqual([195, 163 + 95, 400, 25]);
    expect(track.getAttribute("fill")).toBe(FULL.chargeTrack);
    expect(byTestId(root, "charge-fill").getAttribute("fill")).toBe(FULL.chargeBar);
  });

  it.each([
    [725, 100],
    [1450, 200],
    [2175, 300],
    [2899, 400],
  ] as const)(
    "D3-MAN-028 at %i ms of a 2900 ms charge the fill is linear in the elapsed time: %i px of 400",
    (ms, expected) => {
      const rig = manualRig();
      const { root, advance } = renderRig(rig);
      tapKey(rig, "charge");
      advance(ms);
      expect(numberAttribute(byTestId(root, "charge-fill"), "width")).toBe(expected);
    },
  );

  it("D3-MAN-028 the fill is 0, 200 and 400 px at 0, 50 and 100 % of the charge time (0 draws no fill element)", () => {
    const rig = manualRig({ manual: { defaultEnergyAdu: 100 } });
    const { root, advance } = renderRig(rig);
    tapKey(rig, "charge");
    expect(allByTestId(root, "charge-fill")).toHaveLength(0);
    advance(620);
    expect(numberAttribute(byTestId(root, "charge-fill"), "width")).toBe(200);
    advance(619);
    expect(numberAttribute(byTestId(root, "charge-fill"), "width")).toBe(400);
  });

  it("D3-MAN-028 the bar goes with the charge: it shows only while charging", () => {
    const rig = manualRig({ manual: { defaultEnergyAdu: 100 } });
    const { root, advance } = renderRig(rig);
    expect(allByTestId(root, "charge-bar")).toHaveLength(0);
    tapKey(rig, "charge");
    advance(100);
    expect(allByTestId(root, "charge-bar")).toHaveLength(1);
    advance(1140);
    expect(allByTestId(root, "charge-bar")).toHaveLength(0);
  });
});
