import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { aedRig, showPatient, NOT_SHOCKABLE, SHOCKABLE } from "../machine/aed-rig.test-support.js";
import { tapKey } from "../machine/manual-rig.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { promptTextWidth } from "./prompt-wrap.js";
import {
  FULL,
  HIGH,
  allByTestId,
  byTestId,
  nthOf,
  numberAttribute,
} from "./screen.test-support.js";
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

/** A rendered AED screen. */
function render(
  options: ManualRigOptions = {},
  language: "en" | "cs" | "uk" = "en",
): RenderedScreen {
  return renderRig(aedRig(options), language);
}

/** The top of the therapy window of a rendered screen: the layout offsets are from it. */
function topOf(root: Element): number {
  return numberAttribute(byTestId(root, "window-fill"), "y");
}

/** The baselines of the elements with a test id, in document order. */
function baselinesOf(root: Element, testId: string): readonly number[] {
  return allByTestId(root, testId).map((element) => numberAttribute(element, "y"));
}

/** The pictograms drawn, as their ids. */
function pictogramsOf(root: Element): readonly string[] {
  return ["cable", "pads", "cpr"]
    .filter((id) => allByTestId(root, `pictogram-${id}`).length > 0)
    .concat(allByTestId(root, "pads-tile").length > 0 ? ["shock"] : []);
}

describe("MonitorD3 AED window: the states", () => {
  it("D3-AED-012 D3-AED-014 D3-SCR-048 OQ-2455 the window carries the label AED centred on x 86 and, while the pads are asked for, one bold line centred in the prompt slot with its cap top at window top + 26", () => {
    const { root } = render({ simulation: { therapyCable: false } });
    expect(textsOf(root, "window-text-mode")).toEqual(["AED"]);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Connect Pads Cable"]);
    const line = byTestId(root, "therapy-line-prompt");
    expect(numberAttribute(line, "x")).toBe(395);
    expect(line.getAttribute("text-anchor")).toBe("middle");
    expect(line.getAttribute("fill")).toBe(FULL.therapyText);
    expect(numberAttribute(line, "y")).toBe(topOf(root) + 26 + 27);
    const mode = byTestId(root, "window-text-mode");
    expect([numberAttribute(mode, "x"), mode.getAttribute("text-anchor")]).toEqual([86, "middle"]);
  });

  it.each([
    ["connectCable", { simulation: { therapyCable: false } }, ["Connect Pads Cable"], ["cable"]],
    [
      "applyPads",
      { patient: { ...SHOCKABLE, attachments: { pads: false } } },
      ["Apply Pads"],
      ["pads"],
    ],
  ] as const)(
    "D3-AED-013 D3-AED-021 D3-AED-022 %s: the text and the pictogram of the state, no bar and no countdown",
    (_phase, options, lines, pictograms) => {
      const { root } = render(options);
      expect(textsOf(root, "therapy-line-prompt")).toEqual(lines);
      expect(pictogramsOf(root)).toEqual(pictograms);
      expect(allByTestId(root, "charge-bar")).toHaveLength(0);
      expect(allByTestId(root, "window-text-energy")).toHaveLength(0);
    },
  );

  it("D3-AED-031 analyzing: Analyzing, and Do Not Touch Patient! on two bold lines, no pictogram", () => {
    const { root } = render();
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Analyzing,", "Do Not Touch Patient!"]);
    expect(pictogramsOf(root)).toEqual([]);
    const lines = allByTestId(root, "therapy-line-prompt");
    expect(numberAttribute(nthOf(lines, 0), "y")).toBeLessThan(
      numberAttribute(nthOf(lines, 1), "y"),
    );
    // D3-AED-014: the two bold lines have their cap tops at + 26 and + 77 (pitch 51).
    expect(baselinesOf(root, "therapy-line-prompt")).toEqual([
      topOf(root) + 26 + 27,
      topOf(root) + 77 + 27,
    ]);
  });

  it("D3-AED-040 D3-AED-017 D3-MAN-049 OQ-2488 shockAdvised: Shock Advised! bold at window top + 17 and Charging to 200 J in the regular class therapySubPrompt at + 66, the empty outlined bar under them (outline box x 194..595, + 104..+133), no pictogram", () => {
    const { root, advance } = render();
    advance(6000);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Shock Advised!"]);
    expect(textsOf(root, "therapy-line-subPrompt")).toEqual(["Charging to 200 J"]);
    const top = topOf(root);
    const first = byTestId(root, "therapy-line-prompt");
    const second = byTestId(root, "therapy-line-subPrompt");
    expect(first.getAttribute("data-type")).toBe("therapyPrompt");
    expect(second.getAttribute("data-type")).toBe("therapySubPrompt");
    expect(second.getAttribute("fill")).toBe(FULL.therapyText);
    expect([numberAttribute(first, "x"), numberAttribute(second, "x")]).toEqual([395, 395]);
    expect(numberAttribute(first, "y")).toBe(top + 17 + 27);
    expect(numberAttribute(second, "y")).toBe(top + 66 + 22);
    expect(allByTestId(root, "charge-bar")).toHaveLength(1);
    expect(allByTestId(root, "charge-fill")).toHaveLength(0);
    const track = byTestId(root, "charge-track");
    expect(["x", "y", "width", "height"].map((name) => numberAttribute(track, name))).toEqual([
      195,
      top + 105,
      400,
      28,
    ]);
    const outline = byTestId(root, "charge-outline");
    expect(outline.getAttribute("stroke")).toBe(FULL.therapyText);
    expect(outline.getAttribute("stroke-width")).toBe("1");
    // The stroke is centred 0.5 px inside the outline box x 194..595, + 104..+133.
    expect(["x", "y", "width", "height"].map((name) => numberAttribute(outline, name))).toEqual([
      194.5,
      top + 104.5,
      401,
      29,
    ]);
    expect(numberAttribute(track, "y")).toBeGreaterThan(numberAttribute(second, "y"));
    expect(pictogramsOf(root)).toEqual([]);
  });

  it("D3-AED-017 D3-MAN-049 charging: the bar fills with the charge, 0 % at the start and 50 % half way", () => {
    const { root, advance } = render();
    advance(6000 + 2600);
    expect(allByTestId(root, "charge-fill")).toHaveLength(0);
    advance(chargeTimeMs(200) / 2);
    expect(numberAttribute(byTestId(root, "charge-fill"), "width")).toBe(200);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Shock Advised!"]);
    expect(textsOf(root, "therapy-line-subPrompt")).toEqual(["Charging to 200 J"]);
    advance(chargeTimeMs(200) / 2);
    expect(allByTestId(root, "charge-bar")).toHaveLength(0);
  });

  it("D3-AED-042 D3-AED-013 charged: Do Not Touch Patient! and Press Shock Button with the shock pictogram (the pads tile of 07 at x 25..154, window top + 64..+131), no bar", () => {
    const { root, advance } = render();
    advance(6000 + 2600 + chargeTimeMs(200));
    expect(textsOf(root, "therapy-line-prompt")).toEqual([
      "Do Not Touch Patient!",
      "Press Shock Button",
    ]);
    expect(pictogramsOf(root)).toEqual(["shock"]);
    const tile = byTestId(root, "pads-tile-fill");
    expect([
      numberAttribute(tile, "x"),
      numberAttribute(tile, "y"),
      numberAttribute(tile, "width"),
      numberAttribute(tile, "height"),
    ]).toEqual([25, topOf(root) + 64, 130, 68]);
    expect(allByTestId(root, "charge-bar")).toHaveLength(0);
  });

  it("D3-AED-049 shockDelivered: Shock Delivered and the energy delivered with one decimal in small grey, no pictogram", () => {
    const { root, rig, advance } = render();
    advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Shock Delivered"]);
    expect(textsOf(root, "therapy-line-note")).toEqual(["200.0 J Delivered"]);
    expect(byTestId(root, "therapy-line-note").getAttribute("fill")).toBe("#3F4A55");
    expect(numberAttribute(byTestId(root, "therapy-line-prompt"), "y")).toBe(topOf(root) + 24 + 27);
    expect(numberAttribute(byTestId(root, "therapy-line-note"), "y")).toBe(topOf(root) + 80 + 18);
    expect(pictogramsOf(root)).toEqual([]);
  });

  it("D3-AED-053 impedanceHigh: Impedance Too High, Shock Not Delivered on two wrapped lines, no pictogram", () => {
    const { root, rig, advance } = render({ simulation: { padImpedanceOhm: 350 } });
    advance(6000 + 2600 + chargeTimeMs(200));
    tapKey(rig, "shock");
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual([
      "Impedance Too High,",
      "Shock Not Delivered",
    ]);
    expect(baselinesOf(root, "therapy-line-prompt")).toEqual([
      topOf(root) + 26 + 27,
      topOf(root) + 77 + 27,
    ]);
    expect(pictogramsOf(root)).toEqual([]);
  });

  it("D3-AED-066 D3-AED-014 noShock: No Shock Advised! on one line at window top + 26, no pictogram", () => {
    const { root, advance } = render({ patient: NOT_SHOCKABLE });
    advance(6000);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["No Shock Advised!"]);
    expect(baselinesOf(root, "therapy-line-prompt")).toEqual([topOf(root) + 26 + 27]);
    expect(pictogramsOf(root)).toEqual([]);
  });

  it("D3-AED-068 nsaMonitor: the line alternates No Shock Advised! and Monitoring every 2 s, starting with No Shock Advised!", () => {
    const { root, advance } = render({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    advance(6000);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["No Shock Advised!"]);
    advance(1999);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["No Shock Advised!"]);
    advance(1);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Monitoring"]);
    advance(1999);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Monitoring"]);
    advance(1);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["No Shock Advised!"]);
    expect(pictogramsOf(root)).toEqual([]);
  });

  it("D3-AED-076 D3-AED-018 OQ-2488 cpr: Paused, and If Needed, Begin CPR at window top + 9 and + 51 with the cpr pictogram and the orange countdown in cprCountdown under them, centred on x 395 with its digit top at + 95", () => {
    const { root, rig, advance } = render();
    tapKey(rig, "soft1");
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Paused,", "If Needed, Begin CPR"]);
    expect(baselinesOf(root, "therapy-line-prompt")).toEqual([
      topOf(root) + 9 + 27,
      topOf(root) + 51 + 27,
    ]);
    expect(pictogramsOf(root)).toEqual(["cpr"]);
    expect(textsOf(root, "window-text-countdown")).toEqual(["1:59"]);
    expect(byTestId(root, "window-text-countdown").getAttribute("fill")).toBe(FULL.energy);
    expect(byTestId(root, "window-text-countdown").getAttribute("data-type")).toBe("cprCountdown");
    expect(allByTestId(root, "window-text-energy")).toHaveLength(0);
    const countdown = byTestId(root, "window-text-countdown");
    expect([numberAttribute(countdown, "x"), numberAttribute(countdown, "y")]).toEqual([
      395,
      topOf(root) + 95 + 60,
    ]);
    expect(countdown.getAttribute("text-anchor")).toBe("middle");
    const second = nthOf(allByTestId(root, "therapy-line-prompt"), 1);
    expect(numberAttribute(countdown, "y")).toBeGreaterThan(numberAttribute(second, "y"));
  });
});

describe("MonitorD3 AED countdown of the CPR status", () => {
  it.each([
    [0, "1:59"],
    [999, "1:59"],
    [1000, "1:58"],
    [60_000, "0:59"],
    [119_000, "0:00"],
    [119_999, "0:00"],
  ] as const)(
    "D3-AED-078 D3-AED-018 %i ms into a 120 s CPR status the countdown shows %s",
    (elapsed, text) => {
      const { root, rig, advance } = render({ patient: NOT_SHOCKABLE });
      tapKey(rig, "soft1");
      advance(elapsed);
      expect(textsOf(root, "window-text-countdown")).toEqual([text]);
    },
  );

  it("D3-AED-078 D3-SET-408 a 180 s CPR status shows 2:59 at 0 ms and a 30 s one 0:29", () => {
    const long = render({ patient: NOT_SHOCKABLE, aed: { cprTimeS: 180 } });
    tapKey(long.rig, "soft1");
    long.advance(0);
    expect(textsOf(long.root, "window-text-countdown")).toEqual(["2:59"]);
    cleanup();
    const short = render({ patient: NOT_SHOCKABLE, aed: { cprTimeS: 30 } });
    tapKey(short.rig, "soft1");
    short.advance(0);
    expect(textsOf(short.root, "window-text-countdown")).toEqual(["0:29"]);
  });

  it("D3-AED-079 the countdown is gone with the CPR status: at 120 s the analysis shows", () => {
    const { root, rig, advance } = render({ patient: NOT_SHOCKABLE });
    tapKey(rig, "soft1");
    advance(120_000);
    expect(allByTestId(root, "window-text-countdown")).toHaveLength(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Analyzing,", "Do Not Touch Patient!"]);
  });
});

describe("MonitorD3 AED right column", () => {
  it("D3-AED-015 Shocks: above Energy: with the values right-aligned at x 790 and their cap tops at window top + 100 and + 134, the labels at x 616 three px lower; Energy: shows the energy of the next shock without a space", () => {
    const { root } = render();
    const top = topOf(root);
    expect(baselinesOf(root, "shock-line-value")).toEqual([top + 100 + 24]);
    expect(baselinesOf(root, "energy-line-value")).toEqual([top + 134 + 24]);
    const labels = allByTestId(root, "window-text-info");
    expect(labels.map((label) => label.textContent)).toEqual(["Shocks:", "Energy:"]);
    expect(labels.map((label) => numberAttribute(label, "x"))).toEqual([616, 616]);
    expect(labels.map((label) => numberAttribute(label, "y"))).toEqual([
      top + 103 + 18,
      top + 137 + 18,
    ]);
    expect(numberAttribute(byTestId(root, "energy-line-value"), "x")).toBe(790);
    expect(textsOf(root, "energy-line-value")).toEqual(["200J"]);
    expect(textsOf(root, "shock-line-value")).toEqual(["0"]);
    const energy = byTestId(root, "energy-line-value");
    const shocks = byTestId(root, "shock-line-value");
    expect(numberAttribute(shocks, "y")).toBeLessThan(numberAttribute(energy, "y"));
    expect(energy.getAttribute("text-anchor")).toBe("end");
    expect(textsOf(root, "energy-line").length).toBeGreaterThan(0);
  });

  it.each([
    ["adult", 200],
    ["pediatric", 50],
  ] as const)(
    "D3-AED-015 D3-AED-061 Energy: shows the first AED energy of the %s category: %i J",
    (category, energy) => {
      const { root } = render({ general: { patientCategory: category } });
      expect(textsOf(root, "energy-line-value")).toEqual([`${String(energy)}J`]);
    },
  );

  it("D3-AED-015 Energy: shows 360 J from the third shock on", () => {
    const { root, rig, advance } = render({ aed: { shockSeries: 3 } });
    for (const energy of [200, 300]) {
      advance(6000 + 2600 + chargeTimeMs(energy as 200));
      tapKey(rig, "shock");
      advance(1200);
    }
    expect(textsOf(root, "energy-line-value")).toEqual(["360J"]);
    expect(textsOf(root, "shock-line-value")).toEqual(["2"]);
  });

  it("D3-AED-016 Energy: is red from charge done until the end of shockDelivered, with the energy of the next shock, and normal before and after", () => {
    const { root, rig, advance } = render();
    const fill = (): string | null => byTestId(root, "energy-line-value").getAttribute("fill");
    expect(fill()).toBe(FULL.therapyLabel);
    advance(6000 + 2600 + chargeTimeMs(200) - 1);
    expect(fill()).toBe(FULL.therapyLabel);
    advance(1);
    expect(fill()).toBe(FULL.energyCharged);
    tapKey(rig, "shock");
    advance(0);
    expect(textsOf(root, "energy-line-value")).toEqual(["300J"]);
    expect(fill()).toBe(FULL.energyCharged);
    advance(1199);
    expect(fill()).toBe(FULL.energyCharged);
    advance(1);
    expect(fill()).toBe(FULL.therapyLabel);
  });

  it("D3-AED-016 the colour is normal after an auto disarm", () => {
    const { root, advance } = render();
    advance(6000 + 2600 + chargeTimeMs(200) + 30_000);
    expect(byTestId(root, "energy-line-value").getAttribute("fill")).toBe(FULL.therapyLabel);
  });

  it("D3-AED-015 the contact impedance indicator is at the top of the column when its setup field is on, and the boxes of Shocks: and Energy: do not move", () => {
    const off = render();
    const energyOff = numberAttribute(byTestId(off.root, "energy-line-value"), "y");
    const shocksOff = numberAttribute(byTestId(off.root, "shock-line-value"), "y");
    expect(allByTestId(off.root, "impedance-indicator")).toHaveLength(0);
    cleanup();
    const on = render({ manual: { impedanceIndicator: true } });
    expect(allByTestId(on.root, "impedance-indicator")).toHaveLength(1);
    expect(numberAttribute(byTestId(on.root, "energy-line-value"), "y")).toBe(energyOff);
    expect(numberAttribute(byTestId(on.root, "shock-line-value"), "y")).toBe(shocksOff);
    expect(numberAttribute(byTestId(on.root, "impedance-box"), "y")).toBeLessThan(shocksOff);
  });

  it("D3-AED-021 D3-AED-022 the indicator shows all white and --- without the cable and the red third circle and --- without the pads", () => {
    const noCable = render({
      manual: { impedanceIndicator: true },
      simulation: { therapyCable: false },
    });
    expect(textsOf(noCable.root, "impedance-value")).toEqual(["---"]);
    expect(allByTestId(noCable.root, "impedance-circle-2")[0]?.getAttribute("data-colour")).toBe(
      "white",
    );
    cleanup();
    const noPads = render({
      manual: { impedanceIndicator: true },
      patient: { ...SHOCKABLE, attachments: { pads: false } },
    });
    expect(textsOf(noPads.root, "impedance-value")).toEqual(["---"]);
    expect(allByTestId(noPads.root, "impedance-circle-2")[0]?.getAttribute("data-colour")).toBe(
      "red",
    );
  });

  it("D3-AED-019 the microphone symbol of voice recording is never shown", () => {
    const { root, advance } = render();
    for (const wait of [0, 6000, 2600, chargeTimeMs(200)]) {
      advance(wait);
      expect(allByTestId(root, "microphone")).toHaveLength(0);
    }
  });
});

describe("MonitorD3 AED layout and palettes", () => {
  it("D3-AED-010 D3-SCR-017 with Monitor Para. Off the AED window sits y 259..424 with no auxiliary row; with an auxiliary parameter the window is y 163..328 above the auxiliary row", () => {
    const plain = render();
    expect(allByTestId(plain.root, "wave-row-auxWave")).toHaveLength(0);
    const frame = byTestId(plain.root, "window-fill");
    expect([numberAttribute(frame, "y"), numberAttribute(frame, "height")]).toEqual([259, 166]);
    cleanup();
    const aux = render({ manual: { monitorPara: "co2" } });
    const auxFrame = byTestId(aux.root, "window-fill");
    expect([numberAttribute(auxFrame, "y"), numberAttribute(auxFrame, "height")]).toEqual([
      163, 166,
    ]);
  });

  it("D3-AED-010 the AED window has no wave2, wave3 or other blocks: the ecg block and the auxiliary block only", () => {
    const { root } = render({ manual: { monitorPara: "co2" } });
    expect(allByTestId(root, "wave-row-wave2")).toHaveLength(0);
    expect(allByTestId(root, "wave-row-wave3")).toHaveLength(0);
  });

  it("D3-SCR-078 D3-SCR-087 D3-AED-091 in high contrast the window is white, the texts and the countdown black, and the pictograms keep their drawing", () => {
    const { root, rig, advance } = render({
      patient: NOT_SHOCKABLE,
      display: { highContrast: true },
    });
    tapKey(rig, "soft1");
    advance(0);
    expect(byTestId(root, "window-fill").getAttribute("fill")).toBe(HIGH.therapyBg);
    expect(allByTestId(root, "therapy-line-prompt")[0]?.getAttribute("fill")).toBe(
      HIGH.therapyText,
    );
    expect(byTestId(root, "window-text-countdown").getAttribute("fill")).toBe(HIGH.energy);
    expect(pictogramsOf(root)).toEqual(["cpr"]);
  });

  it("D3-AED-029 D3-ECG-063 with unusable electrodes the window prompt replaces the Pads/Paddles Off alarm: it asks for the cable or the pads", () => {
    const { root, rig, advance } = render();
    showPatient(rig, { ...SHOCKABLE, attachments: { pads: false } });
    advance(0);
    expect(textsOf(root, "therapy-line-prompt")).toEqual(["Apply Pads"]);
    expect(allByTestId(root, "tech-alarm")).toHaveLength(0);
  });

  it.each(["cs", "uk"] as const)(
    "D3-MSG-011 D3-AED-014 OQ-2459 every AED prompt in %s fits the prompt slot: the widest line is at most 378 px",
    (language) => {
      const widths: number[] = [];
      const cases: readonly ManualRigOptions[] = [
        { simulation: { therapyCable: false } },
        { patient: { ...SHOCKABLE, attachments: { pads: false } } },
        {},
        { patient: NOT_SHOCKABLE },
        { patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } },
      ];
      for (const options of cases) {
        const { root, rig, advance } = render(options, language);
        for (const wait of [0, 6000, 2600, 0, 2000, 2000]) {
          advance(wait);
          widths.push(...textsOf(root, "therapy-line-prompt").map((text) => promptTextWidth(text)));
        }
        tapKey(rig, "soft1");
        advance(0);
        widths.push(...textsOf(root, "therapy-line-prompt").map((text) => promptTextWidth(text)));
        cleanup();
      }
      expect(Math.max(...widths)).toBeLessThanOrEqual(PROMPT_LIMIT_PX);
    },
  );
});
