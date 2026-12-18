import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  chargeFully,
  manualRig,
  selectEnergy,
  tapKey,
} from "../machine/manual-rig.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { promptTextWidth, wrapPrompt } from "./prompt-wrap.js";
import { FULL, HIGH, allByTestId, byTestId, numberAttribute } from "./screen.test-support.js";
import { PROMPT_LIMIT_PX } from "./therapy-layout.js";
import { renderRig } from "./ui-render.test-support.js";

import type { ManualRigOptions } from "../machine/manual-rig.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The text of the elements with a test id, in document order. */
function textsOf(root: Element, testId: string): readonly string[] {
  return allByTestId(root, testId).map((element) => element.textContent);
}

/** A rendered Manual Defib screen. */
function render(
  options: ManualRigOptions = {},
  language: "en" | "cs" | "uk" = "en",
): RenderedScreen {
  return renderRig(manualRig({ manual: { monitorPara: "co2" }, ...options }), language);
}

describe("MonitorD3 Manual Defib therapy window", () => {
  it("D3-MAN-010 D3-MAN-012 D3-SCR-048 ready: Manual centred on x 86, Select Energy: (J) in bold black at window top + 15 and the energy as a large orange number without a unit at + 59, centred in x 200..589; no notice line", () => {
    const { root } = render();
    expect(textsOf(root, "window-text-mode")).toEqual(["Manual"]);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Select Energy: (J)"]);
    expect(textsOf(root, "window-text-energy")).toEqual(["200"]);
    expect(allByTestId(root, "therapy-line-note")).toHaveLength(0);
    const line = byTestId(root, "therapy-line-prompt");
    expect(numberAttribute(line, "x")).toBe(395);
    expect(line.getAttribute("text-anchor")).toBe("middle");
    expect(line.getAttribute("fill")).toBe(FULL.therapyText);
    expect(byTestId(root, "window-text-energy").getAttribute("fill")).toBe(FULL.energy);
    // Cap tops: 163 + 15 for the prompt (cap 27) and 163 + 59 for the number (digits 69).
    expect(numberAttribute(line, "y")).toBe(163 + 15 + 27);
    const number = byTestId(root, "window-text-energy");
    expect([numberAttribute(number, "x"), numberAttribute(number, "y")]).toEqual([
      395,
      163 + 59 + 69,
    ]);
    const mode = byTestId(root, "window-text-mode");
    expect([numberAttribute(mode, "x"), mode.getAttribute("text-anchor")]).toEqual([86, "middle"]);
  });

  it("D3-MAN-011 the values are right-aligned at x 790 with their cap tops at window top + 100 and + 134, the labels left-aligned at x 616 with their cap tops 3 px lower", () => {
    const { root } = render();
    const values = [byTestId(root, "energy-line-value"), byTestId(root, "shock-line-value")];
    expect(values.map((value) => numberAttribute(value, "x"))).toEqual([790, 790]);
    expect(values.map((value) => numberAttribute(value, "y"))).toEqual([
      163 + 100 + 24,
      163 + 134 + 24,
    ]);
    const labels = allByTestId(root, "window-text-info");
    expect(labels.map((label) => label.textContent)).toEqual(["Energy:", "Shocks:"]);
    expect(labels.map((label) => numberAttribute(label, "x"))).toEqual([616, 616]);
    expect(labels.map((label) => numberAttribute(label, "y"))).toEqual([
      163 + 103 + 18,
      163 + 137 + 18,
    ]);
  });

  it("D3-MAN-011 D3-MAN-014 Energy: above Shocks: with the values right-aligned in dark navy; the energy is red only while charged", () => {
    const { root, rig, advance } = render();
    expect(textsOf(root, "energy-line-value")).toEqual(["200J"]);
    expect(textsOf(root, "shock-line-value")).toEqual(["0"]);
    const energy = byTestId(root, "energy-line-value");
    const shocks = byTestId(root, "shock-line-value");
    expect(numberAttribute(energy, "y")).toBeLessThan(numberAttribute(shocks, "y"));
    expect(energy.getAttribute("text-anchor")).toBe("end");
    expect(energy.getAttribute("fill")).toBe(FULL.therapyLabel);
    tapKey(rig, "charge");
    advance(2900);
    expect(byTestId(root, "energy-line-value").getAttribute("fill")).toBe(FULL.energyCharged);
    rig.send({ type: "therapy.disarm" });
    advance(0);
    expect(byTestId(root, "energy-line-value").getAttribute("fill")).toBe(FULL.therapyLabel);
  });

  it.each([1, 360] as const)(
    "D3-MAN-012 D3-MAN-011 the energy number and Energy: show %i J",
    (energy) => {
      const { root, rig, advance } = render();
      selectEnergy(rig, energy);
      advance(0);
      expect(textsOf(root, "window-text-energy")).toEqual([String(energy)]);
      expect(textsOf(root, "energy-line-value")).toEqual([`${String(energy)}J`]);
    },
  );

  it("D3-MAN-013 D3-MAN-023 the notice Energy Changed. Please Recharge. shows centred below the number in small grey and goes with Charge", () => {
    const { root, rig, advance } = render();
    tapKey(rig, "charge");
    advance(2900);
    tapKey(rig, "energyUp");
    advance(0);
    expect(textsOf(root, "therapy-line-note")).toEqual(["Energy Changed. Please Recharge."]);
    expect(byTestId(root, "therapy-line-note").getAttribute("fill")).toBe("#3F4A55");
    expect(textsOf(root, "window-text-energy")).toEqual(["300"]);
    tapKey(rig, "charge");
    advance(0);
    expect(allByTestId(root, "therapy-line-note")).toHaveLength(0);
  });

  it("D3-MAN-027 charging: Charging to 200 J in bold black, no energy number, the bar below it", () => {
    const { root, rig, advance } = render();
    tapKey(rig, "charge");
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Charging to 200 J"]);
    expect(allByTestId(root, "window-text-energy")).toHaveLength(0);
    expect(allByTestId(root, "charge-bar")).toHaveLength(1);
    // The line is bold black (therapyPrompt) with its cap top at window top + 24; the bar is not outlined.
    const line = byTestId(root, "therapy-line-prompt");
    expect(line.getAttribute("data-type")).toBe("therapyPrompt");
    expect(numberAttribute(line, "y")).toBe(163 + 24 + 27);
    expect(allByTestId(root, "charge-outline")).toHaveLength(0);
  });

  it("D3-MAN-034 charged: Do Not Touch Patient! and Press Shock Button centred, the pads tile below Manual, no bar", () => {
    const { root, rig, advance } = render();
    chargeFully(rig);
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual([
      "Do Not Touch Patient!",
      "Press Shock Button",
    ]);
    expect(allByTestId(root, "pads-tile")).toHaveLength(1);
    expect(allByTestId(root, "charge-bar")).toHaveLength(0);
    expect(
      allByTestId(root, "therapy-line-prompt").map((line) => numberAttribute(line, "y")),
    ).toEqual([163 + 26 + 27, 163 + 77 + 27]);
  });

  it("D3-MAN-034 the pads tile is 130 x 68 px orange below Manual at x 25, window top + 64, corners 5 px, with a white ring of outer diameter 58 px and 4 px stroke centred at (90, + 98) and a white bolt of 14 x 34 px", () => {
    const { root, rig, advance } = render();
    chargeFully(rig);
    advance(0);
    const tile = byTestId(root, "pads-tile-fill");
    expect([
      numberAttribute(tile, "x"),
      numberAttribute(tile, "y"),
      numberAttribute(tile, "width"),
      numberAttribute(tile, "height"),
    ]).toEqual([25, 163 + 64, 130, 68]);
    expect(tile.getAttribute("fill")).toBe("#F0823C");
    expect(tile.getAttribute("rx")).toBe("5");
    const ring = byTestId(root, "pads-tile-ring");
    expect([numberAttribute(ring, "cx"), numberAttribute(ring, "cy")]).toEqual([90, 163 + 98]);
    // The centre line has the radius 27 and the stroke 4, so the outer diameter is 58.
    expect((numberAttribute(ring, "r") + numberAttribute(ring, "stroke-width") / 2) * 2).toBe(58);
    expect(ring.getAttribute("stroke")).toBe("#FFFFFF");
    const corners = (byTestId(root, "pads-tile-bolt").getAttribute("points") ?? "")
      .split(" ")
      .map((point) => point.split(",").map(Number));
    const xs = corners.map(([x]) => x ?? Number.NaN);
    const ys = corners.map(([, y]) => y ?? Number.NaN);
    expect([Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]).toEqual([
      14, 34,
    ]);
    expect([
      (Math.max(...xs) + Math.min(...xs)) / 2,
      (Math.max(...ys) + Math.min(...ys)) / 2,
    ]).toEqual([90, 163 + 98]);
  });

  it("D3-MAN-041 Charge Removed centred alone for 5 s; Energy in navy", () => {
    const { root, rig, advance } = render();
    chargeFully(rig);
    rig.send({ type: "therapy.disarm" });
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Charge Removed"]);
    expect(numberAttribute(byTestId(root, "therapy-line-prompt"), "y")).toBe(163 + 26 + 27);
    expect(allByTestId(root, "window-text-energy")).toHaveLength(0);
    advance(5000);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Select Energy: (J)"]);
  });

  it.each([
    [1, "1.0 J Delivered"],
    [200, "200.0 J Delivered"],
    [360, "360.0 J Delivered"],
  ] as const)(
    "D3-MAN-044 D3-MSG-005 OQ-2450 a shock at %i J shows Shock Delivered and %s in small grey; the counter shows 1",
    (energy, text) => {
      const { root, rig, advance } = render();
      selectEnergy(rig, energy);
      chargeFully(rig);
      tapKey(rig, "shock");
      advance(0);
      expect(textsOf(root, "therapy-line-prompt")).toEqual(["Shock Delivered"]);
      expect(textsOf(root, "therapy-line-note")).toEqual([text]);
      expect(textsOf(root, "shock-line-value")).toEqual(["1"]);
      expect(numberAttribute(byTestId(root, "therapy-line-prompt"), "y")).toBe(163 + 24 + 27);
      expect(numberAttribute(byTestId(root, "therapy-line-note"), "y")).toBe(163 + 80 + 18);
    },
  );

  it("D3-MAN-011 the shock counter shows 0, 1 and a three-digit count", () => {
    const { root, rig, advance } = render({ manual: { defaultEnergyAdu: 100 } });
    expect(textsOf(root, "shock-line-value")).toEqual(["0"]);
    for (let count = 0; count < 123; count += 1) {
      chargeFully(rig);
      tapKey(rig, "shock");
      rig.advance(5000);
    }
    advance(0);
    expect(textsOf(root, "shock-line-value")).toEqual(["123"]);
  });

  it("D3-MAN-045 D3-MSG-018 Impedance Too High, Shock Not Delivered wraps on two lines in English at the last space that keeps a line inside the prompt", () => {
    const { root, rig, advance } = render({ pads: false });
    chargeFully(rig);
    tapKey(rig, "shock");
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual([
      "Impedance Too High,",
      "Shock Not Delivered",
    ]);
    expect(
      allByTestId(root, "therapy-line-prompt").map((line) => numberAttribute(line, "y")),
    ).toEqual([163 + 26 + 27, 163 + 77 + 27]);
  });

  it.each(["en", "cs", "uk"] as const)(
    "D3-MSG-009 UI-34 in %s every prompt line fits inside therapyPrompt (x 200..589, margin 6 px) and the refusal wraps on two lines at most",
    (language) => {
      const { root, rig, advance } = render(
        { pads: false, manual: { defaultEnergyAdu: 360 } },
        language,
      );
      const widths: number[] = [];
      const collect = (): void => {
        allByTestId(root, "therapy-line-prompt").forEach((line) => {
          widths.push(promptTextWidth(line.textContent));
        });
      };
      collect();
      tapKey(rig, "charge");
      advance(0);
      collect();
      advance(5200);
      collect();
      tapKey(rig, "shock");
      advance(0);
      const refused = textsOf(root, "therapy-line-prompt");
      expect(refused.length).toBeLessThanOrEqual(2);
      collect();
      rig.advance(5000);
      chargeFully(rig);
      rig.send({ type: "therapy.disarm" });
      advance(0);
      collect();
      expect(Math.max(...widths)).toBeLessThanOrEqual(PROMPT_LIMIT_PX);
    },
  );

  it.each([
    ["Impedance Too High, Shock Not Delivered", ["Impedance Too High,", "Shock Not Delivered"]],
    ["Vysoká impedance, výboj neaplikován", ["Vysoká impedance,", "výboj neaplikován"]],
    ["Імпеданс завеликий, розряд не подано", ["Імпеданс завеликий,", "розряд не подано"]],
  ] as const)("D3-MAN-045 wrapping at the widest values: %s", (text, lines) => {
    expect(wrapPrompt(text, PROMPT_LIMIT_PX)).toEqual(lines);
  });

  it("D3-MAN-045 a word wider than the limit stays on a line of its own", () => {
    expect(wrapPrompt("Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa b", 100)).toEqual([
      "Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "b",
    ]);
  });

  it("D3-MAN-002 D3-SET-453 the therapy window is at y 163..328 with an auxiliary row and at y 259..424 without; the contents move with it", () => {
    const aux = render({ manual: { monitorPara: "co2" } });
    const top = (root: Element): number => numberAttribute(byTestId(root, "window-fill"), "y");
    expect(top(aux.root)).toBe(163);
    cleanup();
    const plain = render({ manual: { monitorPara: "off" } });
    expect(top(plain.root)).toBe(259);
    expect(numberAttribute(byTestId(plain.root, "therapy-line-prompt"), "y")).toBe(259 + 15 + 27);
  });

  it("D3-SCR-087 high contrast: the window white, the texts and digits black, the impedance dots in their full-colour tokens, the other therapy colours as recorded", () => {
    const { root, rig, advance } = render({
      manual: { impedanceIndicator: true },
      display: { highContrast: true },
    });
    expect(byTestId(root, "window-fill").getAttribute("fill")).toBe(HIGH.therapyBg);
    expect(HIGH.therapyBg).toBe("#FFFFFF");
    expect(byTestId(root, "therapy-line-prompt").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "window-text-energy").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "energy-line-value").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "impedance-circle-0").getAttribute("fill")).toBe("#5AC846");
    expect(byTestId(root, "impedance-box").getAttribute("fill")).toBe("#0E3150");
    chargeFully(rig);
    advance(0);
    expect(byTestId(root, "pads-tile-fill").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "energy-line-value").getAttribute("fill")).toBe(HIGH.energyCharged);
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    advance(0);
    expect(byTestId(root, "sync-box").getAttribute("fill")).toBe("#BFBFBF");
    expect(byTestId(root, "sync-text").getAttribute("fill")).toBe(HIGH.therapyLabel);
  });

  it("D3-SCR-019 D3-MSG-005 D3-MSG-017 with a menu panel open the therapy window and its texts are not drawn; the keys still act and the window returns with its state when the panel closes", () => {
    const rig = manualRig({ manual: { monitorPara: "co2" } });
    const { root, send, advance } = renderRig(rig);
    send({ type: "press.menu" });
    send({ type: "release.menu" });
    expect(allByTestId(root, "manual-window")).toHaveLength(0);
    expect(allByTestId(root, "therapy-line-prompt")).toHaveLength(0);
    send({ type: "press.energyUp" });
    send({ type: "release.energyUp" });
    send({ type: "press.charge" });
    send({ type: "release.charge" });
    advance(4400);
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toContain(
      "Disarm",
    );
    send({ type: "press.menu" });
    send({ type: "release.menu" });
    expect(textsOf(root, "therapy-line-prompt")).toEqual([
      "Do Not Touch Patient!",
      "Press Shock Button",
    ]);
    expect(textsOf(root, "energy-line-value")).toEqual(["300J"]);
  });
});
