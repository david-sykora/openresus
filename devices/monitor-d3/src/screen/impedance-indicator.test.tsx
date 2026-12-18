import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { manualRig, showPads } from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { allByTestId, byTestId, numberAttribute } from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { ManualRigOptions } from "../machine/manual-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** What the indicator shows: the colours of the three circles, the text and its colour. */
function shown(options: ManualRigOptions): readonly string[] {
  const { root } = renderRig(manualRig({ manual: { impedanceIndicator: true }, ...options }));
  const circles = [0, 1, 2].map(
    (index) =>
      byTestId(root, `impedance-circle-${String(index)}`).getAttribute("data-colour") ?? "",
  );
  const value = byTestId(root, "impedance-value");
  cleanup();
  return [...circles, value.textContent, value.getAttribute("fill") ?? ""];
}

const GREEN = "#5AC846";
const AMBER = "#FABE28";
const RED = "#E61E1E";
const WHITE = "#FFFFFF";

describe("MonitorD3 contact impedance indicator", () => {
  it.each([
    [25, ["green", "white", "white", "25Ω", GREEN]],
    [80, ["green", "white", "white", "80Ω", GREEN]],
    [149, ["green", "white", "white", "149Ω", GREEN]],
    [150, ["white", "amber", "white", "150Ω", AMBER]],
    [300, ["white", "amber", "white", "300Ω", AMBER]],
    [301, ["white", "white", "red", "---", RED]],
    [400, ["white", "white", "red", "---", RED]],
  ] as const)(
    "D3-MAN-050 D3-MAN-051 D3-MAN-052 D3-SET-460 at %i ohm the indicator shows %j",
    (ohm, expected) => {
      expect(shown({ simulation: { padImpedanceOhm: ohm } })).toEqual(expected);
    },
  );

  it("D3-MAN-053 the pads off with the cable plugged in: the red third circle and --- in red", () => {
    expect(shown({ pads: false })).toEqual(["white", "white", "red", "---", RED]);
  });

  it("D3-MAN-053 the cable unplugged: all circles white and --- in white", () => {
    expect(shown({ simulation: { therapyCable: false } })).toEqual([
      "white",
      "white",
      "white",
      "---",
      WHITE,
    ]);
  });

  it("D3-MAN-050 the indicator is a dark rounded box of 180 x 40 px at x 614, window top + 6, radius 5, with 34 px circles at x 619, 657 and 695 centred at + 26 and the value right-aligned at x 780 with its cap top at + 17", () => {
    const { root } = renderRig(
      manualRig({ manual: { impedanceIndicator: true, monitorPara: "co2" } }),
    );
    const box = byTestId(root, "impedance-box");
    expect([
      numberAttribute(box, "x"),
      numberAttribute(box, "y"),
      numberAttribute(box, "width"),
      numberAttribute(box, "height"),
    ]).toEqual([614, 163 + 6, 180, 40]);
    expect(box.getAttribute("fill")).toBe("#0E3150");
    expect(box.getAttribute("rx")).toBe("5");
    const circles = [0, 1, 2].map((index) => byTestId(root, `impedance-circle-${String(index)}`));
    expect(circles.map((circle) => numberAttribute(circle, "r"))).toEqual([17, 17, 17]);
    expect(circles.map((circle) => numberAttribute(circle, "cx") - 17)).toEqual([619, 657, 695]);
    expect(circles.map((circle) => numberAttribute(circle, "cy"))).toEqual([189, 189, 189]);
    const value = byTestId(root, "impedance-value");
    expect(numberAttribute(value, "x")).toBe(780);
    expect(value.getAttribute("text-anchor")).toBe("end");
    expect(numberAttribute(value, "y")).toBe(163 + 17 + 18);
  });

  it("D3-MAN-050 D3-SET-455 with the indicator off the place is empty and the other lines are at the same place", () => {
    const on = renderRig(manualRig({ manual: { impedanceIndicator: true } }));
    const energyOn = numberAttribute(byTestId(on.root, "energy-line-value"), "y");
    const shocksOn = numberAttribute(byTestId(on.root, "shock-line-value"), "y");
    cleanup();
    const off = renderRig(manualRig());
    expect(allByTestId(off.root, "impedance-indicator")).toHaveLength(0);
    expect(numberAttribute(byTestId(off.root, "energy-line-value"), "y")).toBe(energyOn);
    expect(numberAttribute(byTestId(off.root, "shock-line-value"), "y")).toBe(shocksOn);
  });

  it("D3-MAN-054 the indicator follows a change of the pads, the cable or the setup value at once, also while charging and charged", () => {
    const rig = manualRig({ manual: { impedanceIndicator: true } });
    const { root, refresh } = renderRig(rig);
    rig.send({ type: "press.charge" });
    rig.send({ type: "release.charge" });
    rig.advance(3000);
    showPads(rig, false);
    refresh();
    expect(byTestId(root, "impedance-value").textContent).toBe("---");
    showPads(rig, true);
    refresh();
    expect(byTestId(root, "impedance-value").textContent).toBe("80Ω");
    rig.send({
      type: "setup.changed",
      profileId: rig.snapshot().context.profileId,
      profile: {
        ...rig.snapshot().context.profile,
        simulation: { ...rig.snapshot().context.profile.simulation, padImpedanceOhm: 200 },
      },
    });
    refresh();
    expect(byTestId(root, "impedance-value").textContent).toBe("200Ω");
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    refresh();
    expect(byTestId(root, "impedance-circle-0").getAttribute("data-colour")).toBe("white");
  });
});
