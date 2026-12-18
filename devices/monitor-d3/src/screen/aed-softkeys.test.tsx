import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { aedRig, NOT_SHOCKABLE, SHOCKABLE } from "../machine/aed-rig.test-support.js";
import { tapKey } from "../machine/manual-rig.test-support.js";
import { chargeTimeMs } from "../therapy/charge-time.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { SOFT_LABEL_SLOTS } from "./layout.js";
import {
  FULL,
  HIGH,
  allByTestId,
  byTestId,
  nthOf,
  numberAttribute,
} from "./screen.test-support.js";
import { SoftKeyLabels, labelBaselinesOf } from "./SoftKeyLabels.js";
import { numbersOf, pathPoints, pointsOf } from "./svg-geometry.test-support.js";
import { renderRig } from "./ui-render.test-support.js";
import { VoiceVolumeGlyph } from "./VoiceVolumeGlyph.js";

import type { ManualRigOptions } from "../machine/manual-rig.test-support.js";
import type { VolumeLevel } from "../sound/gain.js";
import type { SoftLabelViews } from "./screen-views.js";
import type { PlanePoint } from "./svg-geometry.test-support.js";
import type { RenderedScreen } from "./ui-render.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** The texts drawn in each of the three slots, as lines. */
function slotTexts(root: Element): readonly (readonly string[])[] {
  return [1, 2, 3].map((slot) =>
    allByTestId(byTestId(root, `soft-slot-${String(slot)}`), "soft-label-text").map(
      (text) => text.textContent,
    ),
  );
}

/** Whether a slot has an icon label. */
function hasIcon(root: Element, slot: number): boolean {
  return allByTestId(byTestId(root, `soft-slot-${String(slot)}`), "voice-volume-glyph").length > 0;
}

/** A rendered AED screen at a point of the protocol. */
function renderAed(options: ManualRigOptions, wait: number): RenderedScreen {
  const screen = renderRig(aedRig(options));
  screen.advance(wait);
  return screen;
}

describe("MonitorD3 AED soft keys on the screen", () => {
  it.each([
    ["connectCable", { simulation: { therapyCable: false } }, 0, [[], ["High", "Contrast"], []]],
    [
      "applyPads",
      { patient: { ...SHOCKABLE, attachments: { pads: false } } },
      0,
      [[], ["High", "Contrast"], []],
    ],
    ["analyzing", {}, 0, [["Pause for", "CPR"], ["High", "Contrast"], []]],
    ["shockAdvised", {}, 6000, [["Pause for", "CPR"], ["High", "Contrast"], []]],
    ["charging", {}, 8600, [["Pause for", "CPR"], ["High", "Contrast"], []]],
    ["charged", {}, 8600 + chargeTimeMs(200), [["Pause for", "CPR"], ["High", "Contrast"], []]],
    ["noShock", { patient: NOT_SHOCKABLE }, 6000, [["Pause for", "CPR"], ["High", "Contrast"], []]],
    [
      "nsaMonitor",
      { patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } },
      6000,
      [["Pause for", "CPR"], ["High", "Contrast"], []],
    ],
  ] as const)(
    "D3-AED-090 D3-AED-091 D3-SCR-054 %s: soft1 and soft2 in two lines of the table of 06, soft3 the icon (no text)",
    (_phase, options, wait, expected) => {
      const { root } = renderAed(options, wait);
      expect(slotTexts(root)).toEqual(expected);
      expect(hasIcon(root, 3)).toBe(true);
      expect(hasIcon(root, 1)).toBe(false);
    },
  );

  it("D3-AED-090 shockDelivered keeps Pause for CPR; impedanceHigh has soft1 blank; cpr reads Resume Analyzing", () => {
    const delivered = renderAed({}, 8600 + chargeTimeMs(200));
    tapKey(delivered.rig, "shock");
    delivered.advance(0);
    expect(slotTexts(delivered.root)[0]).toEqual(["Pause for", "CPR"]);
    cleanup();
    const refused = renderAed({ simulation: { padImpedanceOhm: 400 } }, 8600 + chargeTimeMs(200));
    tapKey(refused.rig, "shock");
    refused.advance(0);
    expect(slotTexts(refused.root)[0]).toEqual([]);
    cleanup();
    const cpr = renderAed({}, 0);
    tapKey(cpr.rig, "soft1");
    cpr.advance(0);
    expect(slotTexts(cpr.root)[0]).toEqual(["Resume", "Analyzing"]);
  });

  it("D3-AED-091 D3-SCR-054 in high contrast soft2 reads Full / Color, and a press switches back; the labels stay in the default style", () => {
    const { root, rig, send } = renderAed({}, 0);
    send({ type: "press.soft2" });
    send({ type: "release.soft2" });
    expect(slotTexts(root)[1]).toEqual(["Full", "Color"]);
    expect(rig.snapshot().context.traineeSettings.highContrast).toBe(true);
    for (const label of allByTestId(root, "soft-label")) {
      expect(label.getAttribute("data-style")).toBe("default");
    }
    send({ type: "press.soft2" });
    send({ type: "release.soft2" });
    expect(slotTexts(root)[1]).toEqual(["High", "Contrast"]);
  });

  it("D3-SCR-054 a two-line label is two centred lines 23 px apart, centred in the slot as a block", () => {
    const { root } = renderAed({}, 0);
    const lines = allByTestId(byTestId(root, "soft-slot-1"), "soft-label-text");
    const [slot] = SOFT_LABEL_SLOTS;
    const baselines = labelBaselinesOf(slot, 2);
    expect(lines.map((line) => numberAttribute(line, "y"))).toEqual([...baselines]);
    expect((baselines[1] ?? 0) - (baselines[0] ?? 0)).toBe(23);
    expect(baselines).toEqual([449.5, 472.5]);
    expect(baselines.map((baseline) => baseline - 14)).toEqual([435.5, 458.5]);
    expect(lines.map((line) => numberAttribute(line, "x"))).toEqual([515, 515]);
    for (const baseline of baselines) {
      expect(baseline - 14).toBeGreaterThanOrEqual(slot.top);
      expect(baseline).toBeLessThanOrEqual(slot.bottom + 1);
    }
  });

  it("D3-AED-092 D3-SCR-056 soft3 is an icon label in the default style with its glyph in softKeyText", () => {
    const { root } = renderAed({}, 0);
    const label = nthOf(allByTestId(byTestId(root, "soft-slot-3"), "soft-label"), 0);
    expect(label.getAttribute("data-icon")).toBe("true");
    expect(label.getAttribute("aria-label")).toBe("Voice volume");
    expect(byTestId(label, "soft-label-fill").getAttribute("fill")).toBe(FULL.softKeyFill);
  });

  it.each([
    ["low", 1],
    ["med", 2],
    ["high", 3],
  ] as const)(
    "D3-AED-092 the glyph at the voice volume %s fills %i of the three steps",
    (volume, filled) => {
      const { root } = renderAed({ aed: { voiceVolume: volume } }, 0);
      const steps = allByTestId(root, "voice-volume-step");
      expect(steps).toHaveLength(3);
      expect(steps.map((step) => step.getAttribute("data-filled"))).toEqual(
        [0, 1, 2].map((index) => (index < filled ? "true" : "false")),
      );
      expect(byTestId(root, "voice-volume-glyph").getAttribute("data-level")).toBe(volume);
    },
  );

  it("D3-AED-093 each press of the voice-volume key redraws the glyph: Low, Med, High, Low", () => {
    const { root, send } = renderAed({ aed: { voiceVolume: "low" } }, 0);
    const levels: string[] = [];
    for (let press = 0; press < 4; press += 1) {
      levels.push(byTestId(root, "voice-volume-glyph").getAttribute("data-level") ?? "");
      send({ type: "press.soft3" });
      send({ type: "release.soft3" });
    }
    expect(levels).toEqual(["low", "med", "high", "low"]);
  });
});

describe("MonitorD3 voice-volume glyph", () => {
  const [, , SLOT_THREE] = SOFT_LABEL_SLOTS;

  /** The y of the line from (slot left + 11, slot bottom) to (slot right - 1, slot bottom - 31) at an x (D3-AED-092). */
  function wedgeLineY(x: number): number {
    const startX = SLOT_THREE.left + 11;
    const endX = SLOT_THREE.right - 1;
    return SLOT_THREE.bottom - (31 * (x - startX)) / (endX - startX);
  }

  /** Renders the glyph in the third slot (`soft3`) at a volume in a palette. */
  function renderGlyph(level: VolumeLevel, colours = FULL): HTMLElement {
    const labels: SoftLabelViews = [
      { kind: "blank" },
      { kind: "blank" },
      {
        kind: "icon",
        name: "Voice volume",
        picture: `voiceVolume-${level}`,
        glyph: (props) => VoiceVolumeGlyph({ ...props, level }),
      },
    ];
    return render(() => (
      <svg>
        <SoftKeyLabels labels={labels} colours={colours} />
      </svg>
    )).container;
  }

  it("D3-AED-092 the speaker is a body and a cone at x slot left + 3..+21, y slot top + 3..+29, with three rays to its right that reach slot left + 33", () => {
    const root = renderGlyph("high");
    const speaker = pathPoints(byTestId(root, "voice-volume-speaker").getAttribute("d") ?? "");
    const xs = speaker.map((point) => point.x - SLOT_THREE.left);
    const ys = speaker.map((point) => point.y - SLOT_THREE.top);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([3, 21]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([3, 29]);
    const rays = allByTestId(root, "voice-volume-ray");
    expect(rays).toHaveLength(3);
    const reach = rays.map((ray) => {
      const [x = 0, startY = 0, radius = 0, , , , , , endY = 0] = numbersOf(
        ray.getAttribute("d") ?? "",
      );
      expect(endY).toBe(startY + 2 * radius);
      return x + radius - SLOT_THREE.left;
    });
    expect(reach).toEqual([27, 30, 33]);
    for (const ray of rays) {
      expect(ray.getAttribute("fill")).toBe("none");
      expect(ray.getAttribute("stroke")).toBe(FULL.softKeyText);
    }
  });

  /** The points of each segment of the wedge of `soft3` at the voice volume `high`. */
  function segmentPoints(): readonly (readonly PlanePoint[])[] {
    return allByTestId(renderGlyph("high"), "voice-volume-step").map((step) =>
      pointsOf(step.getAttribute("points") ?? ""),
    );
  }

  it("D3-AED-092 the wedge of soft3 is cut into three segments at x 712..733, 737..763 and 768..793", () => {
    const spans = segmentPoints().map((points) => {
      const xs = points.map((point) => point.x);
      return [Math.min(...xs), Math.max(...xs)];
    });
    expect(spans).toEqual([
      [712, 733],
      [737, 763],
      [768, 793],
    ]);
  });

  it("D3-AED-092 the segments stand on the slot bottom and their tops follow the line from (slot left + 11, slot bottom) to (slot right - 1, slot bottom - 31)", () => {
    const segments = segmentPoints();
    for (const points of segments) {
      expect(points.at(0)?.y).toBe(SLOT_THREE.bottom);
      expect(points.at(3)?.y).toBe(SLOT_THREE.bottom);
      for (const point of points.slice(1, 3)) {
        expect(Math.abs(point.y - wedgeLineY(point.x))).toBeLessThanOrEqual(0.01);
      }
    }
    const rise = SLOT_THREE.bottom - (segments.at(2)?.at(2)?.y ?? 0);
    expect(rise).toBeGreaterThan(29);
    expect(rise).toBeLessThanOrEqual(31);
  });

  /** The points that bound the ink of the speaker, the rays and the segments of a glyph. */
  function glyphPointsOf(glyph: Element): readonly PlanePoint[] {
    return [...glyph.querySelectorAll("path, polygon")].flatMap((element) =>
      element.tagName.toLowerCase() === "polygon"
        ? pointsOf(element.getAttribute("points") ?? "")
        : pathPoints(element.getAttribute("d") ?? ""),
    );
  }

  it("D3-SCR-056 D3-AED-092 the glyph lies inside its slot x 694..795, y 431..476 and is drawn in the softKeyText colour of the palette", () => {
    for (const colours of [FULL, HIGH]) {
      const glyph = byTestId(renderGlyph("high", colours), "voice-volume-glyph");
      const points = glyphPointsOf(glyph);
      expect(Math.min(...points.map((point) => point.x))).toBeGreaterThanOrEqual(SLOT_THREE.left);
      expect(Math.max(...points.map((point) => point.x))).toBeLessThanOrEqual(SLOT_THREE.right + 1);
      expect(Math.min(...points.map((point) => point.y))).toBeGreaterThanOrEqual(SLOT_THREE.top);
      expect(Math.max(...points.map((point) => point.y))).toBeLessThanOrEqual(
        SLOT_THREE.bottom + 1,
      );
      for (const element of glyph.querySelectorAll("polygon, [data-testid='voice-volume-ray']")) {
        expect(element.getAttribute("stroke")).toBe(colours.softKeyText);
      }
      expect(byTestId(glyph, "voice-volume-speaker").getAttribute("fill")).toBe(
        colours.softKeyText,
      );
    }
  });

  it.each([
    ["low", 1],
    ["med", 2],
    ["high", 3],
  ] as const)(
    "D3-AED-092 at the voice volume %s the first %i segments are filled with the text colour and the others are 1 px outlines",
    (volume, filled) => {
      const steps = allByTestId(renderGlyph(volume), "voice-volume-step");
      expect(steps.map((step) => step.getAttribute("fill"))).toEqual(
        [0, 1, 2].map((index) => (index < filled ? FULL.softKeyText : "none")),
      );
      expect(steps.map((step) => step.getAttribute("stroke-width"))).toEqual(["1", "1", "1"]);
      const tops = steps.map((step) => pointsOf(step.getAttribute("points") ?? "").at(2)?.y ?? 0);
      expect(tops).toEqual([...tops].sort((left, right) => right - left));
    },
  );
});
