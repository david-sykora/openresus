import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile, MonitorD3Mode } from "@openresus/protocol";

import { NO_FLASH_HIDE, blockViewOf, parameterOf } from "./block-model.js";
import { boxOf } from "./layout.js";
import { layoutOf } from "./mode-layout.js";
import { ParameterBlock, noValueBarsOf } from "./ParameterBlocks.js";
import {
  FULL,
  HIGH,
  allByTestId,
  byTestId,
  markupOf,
  nthOf,
  numberAttribute,
  translator,
  NO_ECG_BLOCK,
} from "./screen.test-support.js";

import type { BlockView } from "./block-model.js";
import type { BlockId } from "./mode-layout.js";
import type { PaletteColours } from "./palette.js";

afterEach(cleanup);

/** Every block, and the blocks of the factory profile that show limits in the Monitor layout. */
const ALL_BLOCKS: readonly BlockId[] = [
  "ecgBlock",
  "spo2Block",
  "prBlock",
  "co2Block",
  "nibpBlock",
];
const LIMIT_BLOCKS: readonly BlockId[] = ["ecgBlock", "spo2Block", "co2Block", "nibpBlock"];

/** The blocks of a mode for a profile, by id. */
function blocksFor(
  mode: MonitorD3Mode,
  profile: MonitorD3SetupProfile = monitorD3FactoryProfile,
  locale: "en" | "cs" | "uk" = "en",
): ReadonlyMap<BlockId, BlockView> {
  const layout = layoutOf({
    mode,
    monitorPara: profile.manual.monitorPara,
    wave2: "pleth",
    panelOpen: false,
  });
  return new Map(
    layout.blocks.map((slot) => [
      slot.id,
      blockViewOf(slot, profile, profile.general.patientCategory, translator(locale), NO_ECG_BLOCK),
    ]),
  );
}

function blockOf(map: ReadonlyMap<BlockId, BlockView>, id: BlockId): BlockView {
  const found = map.get(id);
  if (found === undefined) {
    throw new Error(`The layout has no ${id}`);
  }
  return found;
}

function renderBlock(view: BlockView, colours: PaletteColours = FULL): HTMLElement {
  return render(() => (
    <svg>
      <ParameterBlock view={view} colours={colours} />
    </svg>
  )).container;
}

/** What a test changes in the factory profile. */
interface ProfileChanges {
  readonly alarms?: Partial<MonitorD3SetupProfile["alarms"]>;
  readonly category?: "adult" | "pediatric";
  readonly co2?: Partial<MonitorD3SetupProfile["co2"]>;
}

/** The factory profile with changes to the alarms, the category or the CO2 unit. */
function profileWith(changes: ProfileChanges): MonitorD3SetupProfile {
  const base = monitorD3FactoryProfile;
  return {
    ...base,
    general: { ...base.general, patientCategory: changes.category ?? base.general.patientCategory },
    alarms: { ...base.alarms, ...changes.alarms },
    co2: { ...base.co2, ...changes.co2 },
  };
}

describe("MonitorD3 parameter blocks", () => {
  it.each([
    ["ecgBlock", "ECG", "bpm", 535, 799, "ecg"],
    ["spo2Block", "SpO2", "%", 535, 688, "spo2"],
    ["prBlock", "PR", "bpm", 690, 799, "spo2"],
    ["co2Block", "CO2", "mmHg", 535, 799, "co2"],
    ["nibpBlock", "NIBP", "mmHg", 535, 799, "nibp"],
  ] as const)(
    "D3-SCR-039 the %s has the label %s left at block left + 7 and the unit %s right-aligned, cap top at block top + 8, in the parameter colour and the class blockLabel",
    (id, label, unit, left, right, token) => {
      const view = blockOf(blocksFor("monitor"), id);
      const root = renderBlock(view);
      const labelElement = byTestId(root, "block-label");
      const unitElement = byTestId(root, "block-unit");
      expect(labelElement.textContent).toBe(label);
      expect(unitElement.textContent).toBe(unit);
      expect(numberAttribute(labelElement, "x")).toBe(left + 7);
      expect(unitElement.getAttribute("text-anchor")).toBe("end");
      expect(numberAttribute(unitElement, "x")).toBe(id === "spo2Block" ? 660 : right - 7);
      const capTop = view.box.top + 8;
      expect(numberAttribute(labelElement, "y")).toBe(capTop + 12);
      expect(numberAttribute(unitElement, "y")).toBe(capTop + 12);
      expect(labelElement.getAttribute("fill")).toBe(new Map(Object.entries(FULL)).get(token));
      expect(unitElement.getAttribute("fill")).toBe(labelElement.getAttribute("fill"));
      expect(labelElement.getAttribute("data-type")).toBe("blockLabel");
    },
  );

  it("D3-SCR-039 the unit of the ECG block ends at x 792 and the % of the SpO2 block at x 660, which leaves room for the perfusion bar", () => {
    const monitor = blocksFor("monitor");
    expect(blockOf(monitor, "ecgBlock").unitX).toBe(792);
    expect(blockOf(monitor, "spo2Block").unitX).toBe(660);
    expect(blockOf(monitor, "prBlock").unitX).toBe(792);
  });

  it("D3-SCR-040 OQ-2413 the limits are the high above the low, right-aligned at block left + 35 and 25 px apart, in the dim parameter colour: 120 and 50 at x 570, caps at y 97..108 and 122..133 in the ECG block y 47..161", () => {
    const view = blockOf(
      blocksFor("manual", {
        ...monitorD3FactoryProfile,
        manual: { ...monitorD3FactoryProfile.manual, monitorPara: "co2" },
      }),
      "ecgBlock",
    );
    const root = renderBlock(view);
    const high = byTestId(root, "limit-high");
    const low = byTestId(root, "limit-low");
    expect([high.textContent, low.textContent]).toEqual(["120", "50"]);
    expect([high.getAttribute("x"), low.getAttribute("x")]).toEqual(["570", "570"]);
    expect([high.getAttribute("text-anchor"), low.getAttribute("text-anchor")]).toEqual([
      "end",
      "end",
    ]);
    expect([numberAttribute(high, "y") - 12, numberAttribute(low, "y") - 12]).toEqual([97, 122]);
    expect([high.getAttribute("fill"), low.getAttribute("fill")]).toEqual([
      FULL.ecgDim,
      FULL.ecgDim,
    ]);
    expect(high.getAttribute("data-type")).toBe("blockLabel");
  });

  it("D3-SCR-040 each block takes its dim colour: SpO2, PR, CO2 and NIBP", () => {
    const monitor = blocksFor(
      "monitor",
      profileWith({
        alarms: {
          pr: { ...monitorD3FactoryProfile.alarms.pr, enabled: true },
          hr: { ...monitorD3FactoryProfile.alarms.hr, enabled: false },
        },
      }),
    );
    const dim = (id: BlockId): string | null =>
      byTestId(renderBlock(blockOf(monitor, id)), "limit-high").getAttribute("fill");
    expect(dim("spo2Block")).toBe(FULL.spo2Dim);
    cleanup();
    expect(dim("prBlock")).toBe(FULL.spo2Dim);
    cleanup();
    expect(dim("co2Block")).toBe(FULL.co2Dim);
    cleanup();
    expect(dim("nibpBlock")).toBe(FULL.nibpDim);
  });

  it("D3-SCR-040 D3-SET-200 D3-SET-202 D3-SET-201 D3-SET-207 the limits are those of the profile for the category in force: adult 120/50, SpO2 100/90, CO2 50/25; paediatric HR 160/75", () => {
    const adult = blocksFor("monitor");
    expect(LIMIT_BLOCKS.map((id) => blockOf(adult, id).limits)).toEqual([
      { high: "120", low: "50" },
      { high: "100", low: "90" },
      { high: "50", low: "25" },
      { high: "160", low: "90" },
    ]);
    const paediatric = blocksFor("monitor", profileWith({ category: "pediatric" }));
    expect(blockOf(paediatric, "ecgBlock").limits).toEqual({ high: "160", low: "75" });
    expect(blockOf(paediatric, "nibpBlock").limits).toEqual({ high: "120", low: "70" });
  });

  it("D3-SCR-040 OQ-2410 the NIBP block shows the pair of the NIBP-Sys row as its limits", () => {
    const profile = profileWith({
      alarms: {
        nibpSys: { ...monitorD3FactoryProfile.alarms.nibpSys, adu: { high: 150, low: 80 } },
      },
    });
    expect(blockOf(blocksFor("monitor", profile), "nibpBlock").limits).toEqual({
      high: "150",
      low: "80",
    });
  });

  it("D3-SCR-040 OQ-2411 with the kPa unit the CO2 limits have one decimal: 50 mmHg is 6.7 kPa and 25 mmHg 3.3 kPa; the unit reads kPa", () => {
    const view = blockOf(blocksFor("monitor", profileWith({ co2: { unit: "kPa" } })), "co2Block");
    expect(view.limits).toEqual({ high: "6.7", low: "3.3" });
    expect(view.unit).toBe("kPa");
  });

  it("D3-SCR-040 a limit of 0 is drawn: the text 0 is in the block", () => {
    const base = blockOf(blocksFor("monitor"), "ecgBlock");
    const root = renderBlock({ ...base, limits: { high: "0", low: "0" } });
    expect([
      byTestId(root, "limit-high").textContent,
      byTestId(root, "limit-low").textContent,
    ]).toEqual(["0", "0"]);
  });

  it("D3-SCR-043 OQ-2072 D3-SET-201 the factory PR alarm is off: the PR block draws no limits and the alarm-off mark, an 18 x 18 px box centred at block left + 24 on the value centre: a triangle outline 1.5 px in alarmOffCross with two strokes 3 px in the text token", () => {
    const view = blockOf(blocksFor("monitor"), "prBlock");
    expect(view.alarmOff).toBe(true);
    const root = renderBlock(view);
    expect(allByTestId(root, "limit-high")).toHaveLength(0);
    expect(allByTestId(root, "limit-low")).toHaveLength(0);
    const mark = byTestId(root, "alarm-off-mark");
    const centre = Math.floor((141 + 20 + 234 + 1) / 2);
    expect(mark.getAttribute("transform")).toBe(
      `translate(${String(714 - 9)} ${String(centre - 9)})`,
    );
    const triangle = byTestId(mark, "alarm-off-triangle");
    expect(triangle.getAttribute("stroke")).toBe(FULL.alarmOffCross);
    expect(triangle.getAttribute("stroke-width")).toBe("1.5");
    expect(triangle.getAttribute("fill")).toBe("none");
    const strokes = allByTestId(mark, "alarm-off-stroke");
    expect(strokes).toHaveLength(2);
    for (const stroke of strokes) {
      expect(stroke.getAttribute("stroke")).toBe(FULL.text);
      expect(stroke.getAttribute("stroke-width")).toBe("3");
      // The strokes reach the corners of the 18 x 18 box, 1.5 px inside it.
      const ends = ["x1", "y1", "x2", "y2"].map((name) => numberAttribute(stroke, name));
      expect(new Set(ends)).toEqual(new Set([1.5, 16.5]));
    }
  });

  it("D3-SCR-043 OQ-2072 the mark lies inside its 18 x 18 box (the triangle and its outline) and its centre is the centre of the box", () => {
    const root = renderBlock(blockOf(blocksFor("monitor"), "prBlock"));
    const points = (byTestId(root, "alarm-off-triangle").getAttribute("d") ?? "")
      .split(/[MLZ ]+/u)
      .filter((part) => part !== "")
      .map(Number);
    const xs = points.filter((_value, index) => index % 2 === 0);
    const ys = points.filter((_value, index) => index % 2 === 1);
    expect(Math.min(...xs) - 0.75).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs) + 0.75).toBeLessThanOrEqual(18);
    expect(Math.min(...ys) - 0.75).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys) + 0.75).toBeLessThanOrEqual(18);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(9);
  });

  it("D3-SCR-043 a block with its alarm on has no alarm-off mark", () => {
    const root = renderBlock(blockOf(blocksFor("monitor"), "ecgBlock"));
    expect(allByTestId(root, "alarm-off-mark")).toHaveLength(0);
  });

  it("D3-SCR-044 in the off phase of the flashing the value is not drawn and the rest of the block stays", () => {
    const view = blockOf(blocksFor("monitor"), "ecgBlock");
    const root = renderBlock({ ...view, hide: { ...NO_FLASH_HIDE, value: true } });
    expect(allByTestId(root, "no-value-bar")).toHaveLength(0);
    expect(byTestId(root, "block-label").textContent).toBe("ECG");
    expect(byTestId(root, "limit-high").textContent).toBe("120");
    cleanup();
    const limit = renderBlock({ ...view, hide: { ...NO_FLASH_HIDE, high: true } });
    expect(allByTestId(limit, "limit-high")).toHaveLength(0);
    expect(byTestId(limit, "limit-low").textContent).toBe("50");
    expect(allByTestId(limit, "no-value-bar")).toHaveLength(3);
    expect(NO_FLASH_HIDE).toEqual({
      value: false,
      high: false,
      low: false,
      awrr: false,
      fi: false,
      sys: false,
      mean: false,
      dia: false,
    });
  });

  it("D3-SCR-045 the heart is drawn at block left + 164, block top + 24 in the ECG block: x 699, y 71 in the ECG block y 47..", () => {
    const view = blockOf(blocksFor("monitor"), "ecgBlock");
    expect(allByTestId(renderBlock(view), "heart")).toHaveLength(0);
    cleanup();
    const root = renderBlock({ ...view, heart: true });
    expect(byTestId(root, "heart").getAttribute("transform")).toBe("translate(699 71)");
    expect(byTestId(root, "heart").getAttribute("fill")).toBe(FULL.heart);
  });

  it("D3-SCR-046 a block does not move: the same view draws the same elements at the same places in every redraw", () => {
    const view = blockOf(blocksFor("monitor"), "co2Block");
    const first = markupOf(renderBlock(view));
    cleanup();
    expect(markupOf(renderBlock(view))).toBe(first);
  });

  it.each([
    ["Monitor", "monitor", "ecgBlock", "valueL"],
    ["Manual Defib", "manual", "ecgBlock", "valueXL"],
    ["Pacer", "pacer", "ecgBlock", "valueXL"],
    ["Monitor SpO2", "monitor", "spo2Block", "valueL"],
    ["Monitor PR", "monitor", "prBlock", "valueM"],
    ["Monitor CO2", "monitor", "co2Block", "valueL"],
  ] as const)("D3-SCR-041 in %s the value of %s has the class %s", (_name, mode, id, typeClass) => {
    expect(blockOf(blocksFor(mode), id).valueClass).toBe(typeClass);
  });

  it("D3-SCR-041 the NIBP block has no main value slot: its values are parts of their own", () => {
    const view = blockOf(blocksFor("monitor"), "nibpBlock");
    expect(view.valueClass).toBeUndefined();
    expect(allByTestId(renderBlock(view), "no-value-bar")).toHaveLength(0);
  });

  it("D3-SCR-041 an ECG block of 110 px or more has valueXL: 110 px yes, 109 px no", () => {
    const slot = (bottom: number): BlockView =>
      blockViewOf(
        { id: "ecgBlock", box: boxOf(535, 47, 799, bottom) },
        monitorD3FactoryProfile,
        "adult",
        translator(),
        NO_ECG_BLOCK,
      );
    expect(slot(47 + 109).valueClass).toBe("valueXL");
    expect(slot(47 + 108).valueClass).toBe("valueL");
  });

  it("D3-SCR-087 in high contrast the labels, limits and bars of a block are black; the alarm-off triangle and strokes are black too (D3-SCR-043)", () => {
    const view = blockOf(blocksFor("monitor"), "prBlock");
    const root = renderBlock(view, HIGH);
    expect(byTestId(root, "block-label").getAttribute("fill")).toBe("#000000");
    expect(allByTestId(root, "no-value-bar").map((bar) => bar.getAttribute("fill"))).toEqual([
      "#000000",
      "#000000",
      "#000000",
    ]);
    expect(allByTestId(root, "alarm-off-stroke")[0]?.getAttribute("stroke")).toBe("#000000");
    expect(byTestId(root, "alarm-off-triangle").getAttribute("stroke")).toBe("#000000");
  });

  it("D3-SCR-039 the parameter of each block: PR has the SpO2 colour", () => {
    expect(ALL_BLOCKS.map((id) => parameterOf(id))).toEqual(["ecg", "spo2", "spo2", "co2", "nibp"]);
  });

  it.each(["cs", "uk"] as const)(
    "D3-SCR-116 the block texts come from the catalogue in %s",
    (locale) => {
      const view = blockOf(blocksFor("monitor", monitorD3FactoryProfile, locale), "ecgBlock");
      expect(view.label.length).toBeGreaterThan(0);
      expect(view.unit).toBe("bpm");
    },
  );
});

/** The no-value bars of one block of the Monitor layout as drawn. */
function drawnBars(id: BlockId): readonly Element[] {
  const root = renderBlock(blockOf(blocksFor("monitor"), id));
  return allByTestId(root, "no-value-bar");
}

describe("MonitorD3 no-value bars", () => {
  it("D3-SCR-042 OQ-2071 each bar is 0.41 h wide and 0.14 h high with gaps of 0.06 h from the left edge, centred 3 px below the value's vertical centre: h 70 gives 28.7 x 9.8 px with 4.2 px gaps", () => {
    const bars = noValueBarsOf(575, 114, "valueXL", 792);
    expect(bars).toHaveLength(3);
    expect(bars.map((bar) => bar.width)).toEqual([28.7, 28.7, 28.7]);
    expect(bars[0]?.height).toBeCloseTo(9.8, 6);
    [575, 575 + 32.9, 575 + 65.8].forEach((x, index) => {
      expect(nthOf(bars, index).x).toBeCloseTo(x, 6);
    });
    expect((bars[0]?.y ?? 0) + (bars[0]?.height ?? 0) / 2).toBeCloseTo(114 + 3, 6);
  });

  it.each([
    ["valueXL", 70],
    ["valueL", 50],
    ["valueM", 41],
    ["valueS", 26],
    ["valueXS", 16],
  ] as const)(
    "D3-SCR-042 OQ-2071 the bars of the class %s follow the digit height %s: 0.41 h x 0.14 h, gaps 0.06 h, centre + 3",
    (typeClass, h) => {
      const bars = noValueBarsOf(0, 100, typeClass, 10_000);
      const first = nthOf(bars, 0);
      expect(first.width).toBeCloseTo(0.41 * h, 6);
      expect(first.height).toBeCloseTo(0.14 * h, 6);
      expect(nthOf(bars, 1).x - first.width).toBeCloseTo(0.06 * h, 6);
      expect(first.y + first.height / 2).toBeCloseTo(103, 6);
    },
  );

  it("D3-SCR-041 D3-SCR-042 the ECG block of Manual Defib draws the three bars from block left + 40 centred 3 px below the value centre in the parameter colour", () => {
    const view = blockOf(
      blocksFor("manual", {
        ...monitorD3FactoryProfile,
        manual: { ...monitorD3FactoryProfile.manual, monitorPara: "co2" },
      }),
      "ecgBlock",
    );
    const root = renderBlock(view);
    const bars = allByTestId(root, "no-value-bar");
    expect(bars).toHaveLength(3);
    expect(numberAttribute(nthOf(bars, 0), "x")).toBe(535 + 40);
    expect(numberAttribute(nthOf(bars, 0), "width")).toBeCloseTo(28.7, 6);
    const first = nthOf(bars, 0);
    const centre = Math.floor((47 + 20 + 162) / 2);
    expect(numberAttribute(first, "y") + numberAttribute(first, "height") / 2).toBeCloseTo(
      centre + 3,
      6,
    );
    expect(bars.every((bar) => bar.getAttribute("fill") === FULL.ecg)).toBe(true);
  });

  it.each([
    ["spo2Block", 575, 642.5, 20.5, 7, 198 + 3],
    ["co2Block", 575, 642.5, 20.5, 7, 292 + 3],
    ["prBlock", 730, 785.35, 16.81, 5.74, 198 + 3],
  ] as const)(
    "D3-SCR-042 OQ-2412 the three bars of the %s start at x %s and end at about x %s without shrinking: %s x %s px, centred at y %s",
    (id, left, right, width, height, centre) => {
      const bars = drawnBars(id);
      expect(bars).toHaveLength(3);
      const first = nthOf(bars, 0);
      const last = nthOf(bars, 2);
      expect(numberAttribute(first, "x")).toBe(left);
      expect(numberAttribute(first, "width")).toBeCloseTo(width, 2);
      expect(numberAttribute(first, "height")).toBeCloseTo(height, 2);
      expect(numberAttribute(last, "x") + numberAttribute(last, "width")).toBeCloseTo(right, 2);
      expect(numberAttribute(first, "y") + numberAttribute(first, "height") / 2).toBeCloseTo(
        centre,
        6,
      );
    },
  );

  it.each([
    ["spo2Block", 660],
    ["prBlock", 792],
  ] as const)(
    "D3-SCR-042 OQ-2412 the right limit of the value slot of the %s is x %s and the three bars end before it",
    (id, right) => {
      const view = blockOf(blocksFor("monitor"), id);
      expect(view.valueRight).toBe(right);
      const last = nthOf(drawnBars(id), 2);
      expect(numberAttribute(last, "x") + numberAttribute(last, "width")).toBeLessThan(right);
    },
  );

  it("D3-SCR-042 OQ-2412 the guard stays: where the slot is narrower than three bars they keep their proportions and end at the right limit", () => {
    const bars = noValueBarsOf(575, 100, "valueL", 600);
    const last = nthOf(bars, 2);
    expect(last.x + last.width).toBeCloseTo(601, 6);
    expect(nthOf(bars, 0).width / nthOf(bars, 0).height).toBeCloseTo(0.41 / 0.14, 6);
  });

  it("D3-SCR-042 where three bars fit (the ECG block, 792) they are exactly 0.41 h wide: 20.5 px at h 50", () => {
    expect(nthOf(noValueBarsOf(575, 100, "valueL", 792), 0).width).toBeCloseTo(20.5, 6);
  });
});

describe("MonitorD3 perfusion meter place", () => {
  it("D3-SCR-039 D3-SCR-122 the % of the SpO2 block is right-aligned at x 660 and the perfusion meter stands directly under it, x 653..663 from block top + 24", () => {
    const view = blockOf(blocksFor("monitor"), "spo2Block");
    const root = renderBlock({ ...view, barFill: 1 });
    expect(numberAttribute(byTestId(root, "block-unit"), "x")).toBe(660);
    const segments = allByTestId(root, "perfusion-segment");
    expect(segments).toHaveLength(17);
    expect(numberAttribute(nthOf(segments, 0), "x")).toBe(653);
    expect(numberAttribute(nthOf(segments, 0), "width")).toBe(11);
    const top = Math.min(...segments.map((segment) => numberAttribute(segment, "y")));
    expect(top).toBeGreaterThanOrEqual(view.box.top + 24);
    // The unit's cap line (block top + 8..20) lies above the meter.
    expect(top).toBeGreaterThan(view.box.top + 20);
  });
});
