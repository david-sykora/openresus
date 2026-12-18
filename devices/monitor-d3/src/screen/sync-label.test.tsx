import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { manualRig } from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { FULL, allByTestId, byTestId, numberAttribute } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

describe("MonitorD3 SYNC label", () => {
  it("D3-SYN-004 with sync on the SYNC label is a 145 x 38 px box at x 635, window top + 51 below the impedance indicator, the text centred on x 707.5 with its cap top at + 61 in dark navy", () => {
    const rig = manualRig({ manual: { impedanceIndicator: true, monitorPara: "co2" } });
    const { root, send } = renderRig(rig);
    expect(allByTestId(root, "sync-label")).toHaveLength(0);
    send({ type: "sync.enter" });
    send({ type: "sync.confirm" });
    const box = byTestId(root, "sync-box");
    expect([
      numberAttribute(box, "x"),
      numberAttribute(box, "y"),
      numberAttribute(box, "width"),
      numberAttribute(box, "height"),
    ]).toEqual([635, 163 + 51, 145, 38]);
    // The box starts below the indicator (window top + 6 to + 45).
    expect(numberAttribute(box, "y")).toBeGreaterThan(
      numberAttribute(byTestId(root, "impedance-box"), "y") + 40,
    );
    const text = byTestId(root, "sync-text");
    expect(text.textContent).toBe("SYNC");
    expect(text.getAttribute("fill")).toBe(FULL.therapyLabel);
    expect(text.getAttribute("text-anchor")).toBe("middle");
    expect([numberAttribute(text, "x"), numberAttribute(text, "y")]).toEqual([
      707.5,
      163 + 61 + 18,
    ]);
  });

  it.each([
    [0, true],
    [399, true],
    [400, false],
    [999, false],
    [1000, true],
    [1399, true],
    [1400, false],
  ] as const)(
    "D3-SYN-005 %i ms after sync on the box is lit=%s, green, and the text is always there",
    (ms, lit) => {
      const rig = manualRig();
      const { root, send, advance } = renderRig(rig);
      send({ type: "sync.enter" });
      send({ type: "sync.confirm" });
      advance(ms);
      expect(allByTestId(root, "sync-box")).toHaveLength(lit ? 1 : 0);
      if (lit) {
        expect(byTestId(root, "sync-box").getAttribute("fill")).toBe("#78E63C");
      }
      expect(byTestId(root, "sync-text").textContent).toBe("SYNC");
    },
  );

  it("D3-SYN-007 Exit Sync removes the label at once; the label stays while charging and charged", () => {
    const rig = manualRig();
    const { root, send, advance } = renderRig(rig);
    send({ type: "sync.enter" });
    send({ type: "sync.confirm" });
    send({ type: "press.charge" });
    send({ type: "release.charge" });
    advance(3000);
    expect(allByTestId(root, "sync-label")).toHaveLength(1);
    send({ type: "sync.exit" });
    expect(allByTestId(root, "sync-label")).toHaveLength(0);
  });

  it("D3-SYN-011 OQ-2449 R-Wave Not Detected shows on the notice line at 3000 ms without an R wave and not at 2999 ms; Energy Changed. Please Recharge. has precedence", () => {
    const rig = manualRig();
    const { root, send, advance } = renderRig(rig);
    send({ type: "sync.enter" });
    send({ type: "sync.confirm" });
    advance(2999);
    expect(allByTestId(root, "therapy-line-note")).toHaveLength(0);
    advance(1);
    expect(byTestId(root, "therapy-line-note").textContent).toBe("R-Wave Not Detected");
    send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 90 });
    expect(allByTestId(root, "therapy-line-note")).toHaveLength(0);
    advance(3045);
    expect(byTestId(root, "therapy-line-note").textContent).toBe("R-Wave Not Detected");
    send({ type: "press.charge" });
    send({ type: "release.charge" });
    advance(1500);
    send({ type: "press.energyUp" });
    send({ type: "release.energyUp" });
    expect(byTestId(root, "therapy-line-note").textContent).toBe(
      "Energy Changed. Please Recharge.",
    );
  });
});
