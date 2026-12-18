import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import {
  BLOCK_LABEL_CAP_OFFSET,
  BLOCK_LABEL_X_OFFSET,
  LIMIT_PITCH,
  LIMIT_X_OFFSET,
  limitHighCapTopOf,
  valueCentreOf,
} from "./block-layout.js";
import { NO_FLASH_HIDE, NO_NIBP_VIEW, blockViewOf } from "./block-model.js";
import { boxOf } from "./layout.js";
import { layoutOf } from "./mode-layout.js";
import {
  TEXT_COLON_EM,
  TEXT_DIGIT_EM,
  VALUE_COLON_EM,
  VALUE_DIGIT_EM,
  VALUE_PAREN_EM,
  VALUE_SLASH_EM,
  VALUE_SPACE_EM,
  digitsWidthOf,
  sysDiaWidthOf,
  timeWidthOf,
} from "./nibp-metrics.js";
import { NIBP_MODE_CENTRE_X_OFFSET, NIBP_VALUE_SHIFT_PX, nibpPartsOf } from "./nibp-parts.js";
import { ParameterBlock } from "./ParameterBlocks.js";
import {
  FULL,
  NO_ECG_BLOCK,
  allByTestId,
  byTestId,
  nthOf,
  numberAttribute,
  translator,
} from "./screen.test-support.js";
import { TYPE_CLASSES, baselineOf, drawnEmOf } from "./typography.js";

import type { NibpView } from "../nibp/nibp-view.js";
import type { BlockView } from "./block-model.js";
import type { Box } from "./layout.js";
import type { NibpBar, NibpLabels, NibpPartText, NibpPartsView } from "./nibp-parts.js";
import type { TypeClass } from "./typography.js";

afterEach(cleanup);

/** The block in Monitor mode and in the auxiliary row of Manual Defib: the same 265 x 95 px at x 535..799, y 330..424 (D3-SCR-013, D3-SCR-016). */
const MONITOR_BOX: Box = boxOf(535, 330, 799, 424);

/** The `view` of the measurement the block draws, with what a test changes. */
function viewOf(overrides: Partial<NibpView> = {}): NibpView {
  return { ...NO_NIBP_VIEW, ...overrides };
}

/** The result `120 /80 (93)` of 16:08 with no `Cuff`. */
const RESULT: Partial<NibpView> = {
  shown: { systolic: 120, diastolic: 80, mean: 93 },
  resultEpochMs: Date.UTC(2020, 7, 14, 16, 8, 45),
  prompt: false,
};

function blockOf(
  overrides: Partial<NibpView> = {},
  locale: "en" | "cs" | "uk" = "en",
  box: Box = MONITOR_BOX,
): BlockView {
  return blockViewOf(
    { id: "nibpBlock", box },
    monitorD3FactoryProfile,
    "adult",
    translator(locale),
    NO_ECG_BLOCK,
    undefined,
    viewOf(overrides),
  );
}

function renderBlock(block: BlockView): HTMLElement {
  return render(() => (
    <svg>
      <ParameterBlock view={block} colours={FULL} />
    </svg>
  )).container;
}

/** The text of a part by id. */
function textOf(root: Element, id: string): string | undefined {
  return allByTestId(root, id)[0]?.textContent;
}

/** The English texts of the parts. */
const LABELS_EN: NibpLabels = {
  mode: "Manual",
  cuff: "Cuff",
  prompt: "Press the NIBP Button",
};

/** The text part with an id; a missing one fails the test. */
function partById(parts: NibpPartsView, id: string): NibpPartText {
  const found = parts.texts.find((part) => part.id === id);
  if (found === undefined) {
    throw new Error(`The parts have no ${id}`);
  }
  return found;
}

/** The number attribute of the one element with a test id. */
function attributeOf(root: Element, id: string, name: string): number {
  return numberAttribute(byTestId(root, id), name);
}

describe("MonitorD3 NIBP block", () => {
  it("D3-NBP-001 D3-NBP-005 the block shows NIBP, the mode text Manual at the top centre, mmHg, the limits and the time of the last result as HH:MM", () => {
    const root = renderBlock(blockOf(RESULT));
    expect(byTestId(root, "block-label").textContent).toBe("NIBP");
    expect(byTestId(root, "block-unit").textContent).toBe("mmHg");
    const mode = byTestId(root, "nibp-mode");
    expect(mode.textContent).toBe("Manual");
    expect(mode.getAttribute("text-anchor")).toBe("middle");
    expect(numberAttribute(mode, "x")).toBe(535 + NIBP_MODE_CENTRE_X_OFFSET);
    expect(numberAttribute(mode, "y")).toBe(baselineOf(330 + BLOCK_LABEL_CAP_OFFSET, "blockLabel"));
    expect(allByTestId(root, "limit-high")).toHaveLength(1);
    expect(textOf(root, "nibp-time")).toBe("16:08");
  });

  it("D3-SCR-125 D3-NBP-001 OQ-2436 a result: `<sys> /<dia>` valueM from block left + 44, `(<mean>)` valueXS right-aligned at block right - 17 (x 782) with its baseline at y 413, the time topLabel at block left + 7 with its cap top at block top + 78 (x 542, y 408..419), all in the NIBP colour", () => {
    const root = renderBlock(blockOf(RESULT));
    const sysDia = byTestId(root, "nibp-sysdia");
    expect(sysDia.textContent).toBe("120 /80");
    expect(sysDia.getAttribute("data-type")).toBe("valueM");
    expect(numberAttribute(sysDia, "x")).toBe(535 + 44);
    expect(sysDia.getAttribute("fill")).toBe(FULL.nibp);
    const mean = byTestId(root, "nibp-mean");
    expect(mean.textContent).toBe("(93)");
    expect(mean.getAttribute("data-type")).toBe("valueXS");
    expect(mean.getAttribute("text-anchor")).toBe("end");
    expect([numberAttribute(mean, "x"), numberAttribute(mean, "y")]).toEqual([782, 413]);
    const time = byTestId(root, "nibp-time");
    expect(time.getAttribute("data-type")).toBe("topLabel");
    expect(time.getAttribute("fill")).toBe(FULL.nibp);
    expect([numberAttribute(time, "x"), numberAttribute(time, "y") - 12]).toEqual([542, 408]);
    expect(allByTestId(root, "nibp-no-value-bar")).toHaveLength(0);
    expect(allByTestId(root, "nibp-mean-bar")).toHaveLength(0);
    expect(allByTestId(root, "nibp-prompt")).toHaveLength(0);
  });

  it("D3-SCR-125 D3-NBP-002 OQ-2436 before the first result: the bars of the systolic and diastolic (3 + 3, nibp-no-value-bar), the slash, the one mean bar 30 x 4 px at x 740..769 and y 402..405, the time 00:00 and on the same cap line the prompt Press the NIBP Button", () => {
    const root = renderBlock(blockOf());
    expect(allByTestId(root, "nibp-sysdia")).toHaveLength(0);
    expect(allByTestId(root, "nibp-mean")).toHaveLength(0);
    expect(allByTestId(root, "nibp-paren-open")).toHaveLength(0);
    const bars = allByTestId(root, "nibp-no-value-bar");
    expect(bars).toHaveLength(6);
    for (const position of ["systolic", "diastolic"]) {
      expect(bars.filter((bar) => bar.getAttribute("data-position") === position)).toHaveLength(3);
    }
    const mean = byTestId(root, "nibp-mean-bar");
    expect(["x", "y", "width", "height"].map((name) => numberAttribute(mean, name))).toEqual([
      740, 402, 30, 4,
    ]);
    expect(mean.getAttribute("fill")).toBe(FULL.nibp);
    expect(textOf(root, "nibp-time")).toBe("00:00");
    expect(textOf(root, "nibp-prompt")).toBe("Press the NIBP Button");
    expect(byTestId(root, "nibp-prompt").getAttribute("data-type")).toBe("blockLabel");
    expect(byTestId(root, "nibp-slash").textContent).toBe("/");
    expect(attributeOf(root, "nibp-prompt", "y")).toBe(attributeOf(root, "nibp-time", "y"));
  });

  it("D3-NBP-041 D3-NBP-029 D3-SCR-125 after a failure that follows a result no value shows in the three positions: the bars of the systolic and diastolic and the one mean bar, no parentheses, no prompt, the time of the last result", () => {
    const root = renderBlock(blockOf({ resultEpochMs: RESULT.resultEpochMs, prompt: false }));
    expect(allByTestId(root, "nibp-no-value-bar")).toHaveLength(6);
    expect(allByTestId(root, "nibp-mean-bar")).toHaveLength(1);
    expect(allByTestId(root, "nibp-paren-open")).toHaveLength(0);
    expect(allByTestId(root, "nibp-prompt")).toHaveLength(0);
    expect(textOf(root, "nibp-time")).toBe("16:08");
  });

  it("D3-NBP-002 the prompt goes with the first result", () => {
    const first = renderBlock(blockOf());
    expect(allByTestId(first, "nibp-prompt")).toHaveLength(1);
    cleanup();
    const second = renderBlock(blockOf(RESULT));
    expect(allByTestId(second, "nibp-prompt")).toHaveLength(0);
  });

  it("D3-SCR-091 D3-SCR-103 D3-SCR-121 the width functions of the parts use the face scales: digits and the pair at 0.78, the time in topLabel at 1.0", () => {
    expect(digitsWidthOf(3, "valueM")).toBeCloseTo(3 * VALUE_DIGIT_EM * 57 * 0.78, 10);
    expect(timeWidthOf()).toBeCloseTo((4 * TEXT_DIGIT_EM + TEXT_COLON_EM) * 17, 10);
    expect(sysDiaWidthOf("120", "60")).toBeCloseTo(
      (5 * VALUE_DIGIT_EM + VALUE_SPACE_EM + VALUE_SLASH_EM) * 57 * 0.78,
      10,
    );
  });

  it("D3-SCR-125 D3-NBP-002 the prompt stands 6 px right of the time and is fitted to end at x 733", () => {
    const root = renderBlock(blockOf());
    const time = byTestId(root, "nibp-time");
    const prompt = byTestId(root, "nibp-prompt");
    const timeWidth = (4 * TEXT_DIGIT_EM + TEXT_COLON_EM) * drawnEmOf("topLabel");
    expect(numberAttribute(prompt, "x")).toBeCloseTo(numberAttribute(time, "x") + timeWidth + 6, 5);
    const parts = nibpPartsOf(viewOf(), MONITOR_BOX, LABELS_EN);
    const fitted = parts.texts.find((part) => part.id === "nibp-prompt");
    expect((fitted?.x ?? 0) + (fitted?.fitWidth ?? 0)).toBeCloseTo(733, 6);
    expect(
      parts.texts
        .filter((part) => part.id !== "nibp-prompt")
        .every((part) => part.fitWidth === undefined),
    ).toBe(true);
  });

  it("D3-SCR-125 D3-NBP-003 OQ-2436 while measuring with a previous result: the previous pair valueS in nibpDim from block left + 44 with its digits at y 355..381, Cuff right-aligned 6 px left of the pressure with its baseline at y 411, the live pressure valueL right-aligned at x 779 with its baseline at y 416; no mean, no mean bar, no prompt", () => {
    const root = renderBlock(blockOf({ ...RESULT, cuffMmHg: 120 }));
    const pair = byTestId(root, "nibp-sysdia");
    expect(pair.textContent).toBe("120 /80");
    expect(pair.getAttribute("data-type")).toBe("valueS");
    expect(pair.getAttribute("fill")).toBe(FULL.nibpDim);
    expect([
      numberAttribute(pair, "x"),
      numberAttribute(pair, "y") - 26,
      numberAttribute(pair, "y"),
    ]).toEqual([579, 355, 381]);
    const pressure = byTestId(root, "nibp-cuff-value");
    expect(pressure.textContent).toBe("120");
    expect(pressure.getAttribute("data-type")).toBe("valueL");
    expect(pressure.getAttribute("text-anchor")).toBe("end");
    expect(pressure.getAttribute("fill")).toBe(FULL.nibp);
    expect([numberAttribute(pressure, "x"), numberAttribute(pressure, "y")]).toEqual([779, 416]);
    const cuff = byTestId(root, "nibp-cuff-label");
    expect(cuff.textContent).toBe("Cuff");
    expect(cuff.getAttribute("data-type")).toBe("blockLabel");
    expect(cuff.getAttribute("text-anchor")).toBe("end");
    expect(numberAttribute(cuff, "y")).toBe(411);
    expect(numberAttribute(cuff, "x")).toBeCloseTo(779 - digitsWidthOf(3, "valueL") - 6, 6);
    expect(allByTestId(root, "nibp-mean")).toHaveLength(0);
    expect(allByTestId(root, "nibp-mean-bar")).toHaveLength(0);
    expect(allByTestId(root, "nibp-prompt")).toHaveLength(0);
    expect(textOf(root, "nibp-time")).toBe("16:08");
  });

  it("D3-SCR-125 D3-NBP-003 the pressure is right-aligned at x 779 whatever its digits: 5, 55 and 280 mmHg", () => {
    for (const cuffMmHg of [5, 55, 280]) {
      const root = renderBlock(blockOf({ ...RESULT, cuffMmHg }));
      expect(attributeOf(root, "nibp-cuff-value", "x")).toBe(779);
      cleanup();
    }
  });

  it("D3-SCR-125 D3-NBP-003 OQ-2436 measuring without a previous result (Cuff 0 before the first result): the bars of valueS in nibpDim with the dim slash, Cuff and the pressure, the time, no prompt, no mean and no mean bar", () => {
    const root = renderBlock(blockOf({ cuffMmHg: 0 }));
    expect(textOf(root, "nibp-cuff-value")).toBe("0");
    expect(allByTestId(root, "nibp-prompt")).toHaveLength(0);
    expect(allByTestId(root, "nibp-mean-bar")).toHaveLength(0);
    const bars = allByTestId(root, "nibp-no-value-bar");
    expect(bars).toHaveLength(6);
    expect(bars.every((bar) => bar.getAttribute("fill") === FULL.nibpDim)).toBe(true);
    const slash = byTestId(root, "nibp-slash");
    expect(slash.getAttribute("data-type")).toBe("valueS");
    expect(slash.getAttribute("fill")).toBe(FULL.nibpDim);
    // The bars of valueS (h 26): 10.66 x 3.64 px, centred 3 px below the digit centre y 368.
    const first = nthOf(bars, 0);
    expect(numberAttribute(first, "width")).toBeCloseTo(0.41 * 26, 6);
    expect(numberAttribute(first, "y") + numberAttribute(first, "height") / 2).toBeCloseTo(
      368 + 3,
      6,
    );
    expect(numberAttribute(first, "x")).toBe(535 + 40);
    expect(textOf(root, "nibp-time")).toBe("00:00");
  });

  it("D3-SCR-125 D3-SCR-042 the bars of the systolic and diastolic before the first result are valueM bars from block left + 40, the slash at the 3-digit place between them, centred 3 px below the pair's centre y 376", () => {
    const parts = nibpPartsOf(viewOf(), MONITOR_BOX, LABELS_EN);
    const systolic = edgesOf(parts.bars, "systolic");
    const diastolic = edgesOf(parts.bars, "diastolic");
    expect(systolic.left).toBe(535 + 40);
    // Three bars of h 41: 16.81 px wide at a pitch of 19.27 px, to about x 630.
    expect(systolic.right).toBeCloseTo(575 + 2 * 19.27 + 16.81, 1);
    const slash = parts.texts.find((part) => part.id === "nibp-slash");
    expect(slash?.x).toBeCloseTo(
      579 + digitsWidthOf(3, "valueM") + VALUE_SPACE_EM * drawnEmOf("valueM"),
      6,
    );
    expect(slash?.x ?? 0).toBeGreaterThan(systolic.right);
    expect(diastolic.left).toBeGreaterThan(slash?.x ?? Number.NaN);
    const first = parts.bars[0];
    expect((first?.y ?? 0) + (first?.height ?? 0) / 2).toBeCloseTo(376 + 3, 6);
  });

  it("D3-SCR-040 D3-SCR-125 the NIBP limits stand right-aligned at x 570 with their cap tops at block top + 34 and + 59 (y 364 and 389)", () => {
    const root = renderBlock(blockOf(RESULT));
    const high = byTestId(root, "limit-high");
    const low = byTestId(root, "limit-low");
    expect([numberAttribute(high, "x"), numberAttribute(low, "x")]).toEqual([570, 570]);
    expect([numberAttribute(high, "y") - 12, numberAttribute(low, "y") - 12]).toEqual([364, 389]);
    expect(limitHighCapTopOf(MONITOR_BOX, "nibpBlock")).toBe(364);
    expect(numberAttribute(low, "y") - numberAttribute(high, "y")).toBe(LIMIT_PITCH);
  });

  it("D3-SCR-044 D3-SCR-125 in the off phase of a flashing numeric the hidden part leaves its place empty and every other part keeps its position", () => {
    const shown = blockOf(RESULT);
    const hidden = blockViewOf(
      { id: "nibpBlock", box: MONITOR_BOX },
      monitorD3FactoryProfile,
      "adult",
      translator(),
      NO_ECG_BLOCK,
      undefined,
      viewOf(RESULT),
      undefined,
      { ...NO_FLASH_HIDE, mean: true },
    );
    const before = renderBlock(shown);
    const after = renderBlock(hidden);
    expect(allByTestId(after, "nibp-mean")).toHaveLength(0);
    for (const id of ["nibp-sysdia", "nibp-time", "nibp-mode"]) {
      expect(attributeOf(after, id, "x")).toBe(attributeOf(before, id, "x"));
      expect(attributeOf(after, id, "y")).toBe(attributeOf(before, id, "y"));
    }
  });

  it("D3-NBP-003 the Cuff 0 of the start shows before the first result without the prompt", () => {
    const root = renderBlock(blockOf({ cuffMmHg: 0 }));
    expect(textOf(root, "nibp-cuff-value")).toBe("0");
    expect(allByTestId(root, "nibp-prompt")).toHaveLength(0);
  });

  it("D3-NBP-005 the mode text reads Manual, Auto or STAT; in Czech and Ukrainian the words of the language", () => {
    for (const [modeText, english] of [
      ["manual", "Manual"],
      ["auto", "Auto"],
      ["stat", "STAT"],
    ] as const) {
      expect(textOf(renderBlock(blockOf({ modeText })), "nibp-mode")).toBe(english);
      cleanup();
    }
    expect(textOf(renderBlock(blockOf({ modeText: "manual" }, "cs")), "nibp-mode")).toBe("Ručně");
    cleanup();
    expect(textOf(renderBlock(blockOf({ modeText: "auto" }, "uk")), "nibp-mode")).toBe("Авто");
  });

  it("D3-NBP-004 the unit is mmHg in every language and no kPa is offered", () => {
    for (const locale of ["en", "cs", "uk"] as const) {
      const root = renderBlock(blockOf(RESULT, locale));
      expect(byTestId(root, "block-unit").textContent).toBe("mmHg");
      cleanup();
    }
  });

  it("D3-NBP-001 the label NIBP, the unit and the limits are those of every block: label at block left + 7, no main value", () => {
    const block = blockOf(RESULT);
    expect(block.valueClass).toBeUndefined();
    expect(block.value).toBeUndefined();
    const root = renderBlock(block);
    expect(numberAttribute(byTestId(root, "block-label"), "x")).toBe(535 + BLOCK_LABEL_X_OFFSET);
    expect(allByTestId(root, "block-value")).toHaveLength(0);
    expect(allByTestId(root, "no-value-bar")).toHaveLength(0);
  });

  it("D3-NBP-001 the other blocks carry no NIBP parts", () => {
    const block = blockViewOf(
      { id: "co2Block", box: boxOf(535, 236, 799, 328) },
      monitorD3FactoryProfile,
      "adult",
      translator(),
      NO_ECG_BLOCK,
    );
    expect(block.nibp).toBeUndefined();
    expect(allByTestId(renderBlock(block), "nibp-parts")).toHaveLength(0);
  });

  it("D3-NBP-001 OQ-2436 the block is the same 265 x 95 px box in Monitor mode and in the auxiliary row", () => {
    const monitor = layoutOf({
      mode: "monitor",
      monitorPara: "off",
      wave2: "pleth",
      panelOpen: false,
    });
    const aux = layoutOf({ mode: "manual", monitorPara: "nibp", wave2: "pleth", panelOpen: false });
    expect(monitor.blocks.find((slot) => slot.id === "nibpBlock")?.box).toEqual(MONITOR_BOX);
    expect(aux.blocks.find((slot) => slot.id === "nibpBlock")?.box).toEqual(MONITOR_BOX);
  });
});

/** The advance in em of the glyphs of the face `value` that are not digits. */
const VALUE_GLYPH_EM: ReadonlyMap<string, number> = new Map([
  ["/", VALUE_SLASH_EM],
  [" ", VALUE_SPACE_EM],
  ["(", VALUE_PAREN_EM],
  [")", VALUE_PAREN_EM],
  [":", VALUE_COLON_EM],
]);

/** The advance in em of a string of the face `value` in this block: digits, slash, space, parentheses and colon. */
function valueEm(text: string): number {
  let sum = 0;
  for (const character of text) {
    sum += VALUE_GLYPH_EM.get(character) ?? VALUE_DIGIT_EM;
  }
  return sum;
}

/** The advance in em of the time `HH:MM` of the face `text`: four digits and the colon. */
function textEm(text: string): number {
  let sum = 0;
  for (const character of text) {
    sum += character === ":" ? TEXT_COLON_EM : TEXT_DIGIT_EM;
  }
  return sum;
}

/** The advance in em of the strings of the face `message` (`blockLabel`) of this block, measured from the bundled face. */
const MESSAGE_EM: ReadonlyMap<string, number> = new Map([
  ["NIBP", 1.998],
  ["mmHg", 2.676],
  ["Manual", 3.004],
  ["Auto", 1.859],
  ["STAT", 1.873],
  ["Ručně", 2.431],
  ["Вручну", 2.935],
  ["Авто", 1.877],
  ["Cuff", 1.615],
  ["Manžeta", 3.403],
  ["Манжета", 3.71],
  ["Press the NIBP Button", 8.722],
  ["Stiskněte tlačítko NIBP", 8.976],
  ["Натисніть кнопку NIBP", 9.258],
]);

/** What a text below the baseline can reach: a descender of the face `message` (0.24 em), the tail of a parenthesis (0.158 em). */
const DESCENT_EM: Readonly<Record<string, number>> = { message: 0.24, value: 0.158, text: 0 };

/** The advance in em of a part by the face of its class. */
function advanceEmOf(part: NibpPartText, face: string): number {
  if (face === "value") {
    return valueEm(part.text);
  }
  return face === "text" ? textEm(part.text) : (MESSAGE_EM.get(part.text) ?? Number.NaN);
}

/** The ink box of a part: its width from the face metrics (a fitted text is at most its fit width), its height from the digit or cap height and the descent. */
function boxOfPart(part: NibpPartText): Box {
  const { emPx, heightPx, face } = entryOf(TYPE_CLASSES, part.typeClass);
  const advance = advanceEmOf(part, face) * drawnEmOf(part.typeClass);
  const width = Math.min(advance, part.fitWidth ?? Number.POSITIVE_INFINITY);
  const left =
    part.anchor === "end" ? part.x - width : part.anchor === "middle" ? part.x - width / 2 : part.x;
  const descent =
    /[()]/u.test(part.text) || face === "message" ? entryOf(DESCENT_EM, face) * emPx : 0;
  return { left, top: part.y - heightPx, right: left + width, bottom: part.y + descent };
}

/** The box of a no-value bar. */
function boxOfBar(bar: NibpBar): Box {
  return { left: bar.x, top: bar.y, right: bar.x + bar.width, bottom: bar.y + bar.height };
}

/** Whether two boxes share area (edges that only touch do not overlap). */
function overlapsArea(first: Box, second: Box): boolean {
  return (
    first.left < second.right &&
    second.left < first.right &&
    first.top < second.bottom &&
    second.top < first.bottom
  );
}

/** The boxes of the shell of the block: the label, the unit and the two limits (up to three digits). */
function shellBoxes(box: Box): readonly Box[] {
  const labelHeight = entryOf(TYPE_CLASSES, "blockLabel").heightPx;
  const labelTop = box.top + BLOCK_LABEL_CAP_OFFSET;
  const limitWidth = 3 * 0.55 * drawnEmOf("blockLabel");
  const limit = (capTop: number): Box => ({
    left: box.left + LIMIT_X_OFFSET - limitWidth,
    top: capTop,
    right: box.left + LIMIT_X_OFFSET,
    bottom: capTop + labelHeight,
  });
  const highTop = limitHighCapTopOf(box, "nibpBlock");
  const em = drawnEmOf("blockLabel");
  return [
    {
      left: box.left + BLOCK_LABEL_X_OFFSET,
      top: labelTop,
      right: box.left + BLOCK_LABEL_X_OFFSET + (MESSAGE_EM.get("NIBP") ?? 0) * em,
      bottom: labelTop + labelHeight,
    },
    {
      left: box.right - 7 - (MESSAGE_EM.get("mmHg") ?? 0) * em,
      top: labelTop,
      right: box.right - 7,
      bottom: labelTop + labelHeight + 0.24 * entryOf(TYPE_CLASSES, "blockLabel").emPx,
    },
    limit(highTop),
    limit(highTop + LIMIT_PITCH),
  ];
}

/** The parts of a view of the block in a locale: texts and bars with the shell of the block. */
function partsOf(overrides: Partial<NibpView>, locale: "en" | "cs" | "uk" = "en"): readonly Box[] {
  const t = translator(locale);
  const view = viewOf(overrides);
  const labels: NibpLabels = {
    mode: t.t(`device.monitorD3.screen.nibpMode.${view.modeText}`),
    cuff: t.t("device.monitorD3.screen.block.cuff"),
    prompt: t.t("device.monitorD3.msg.pressTheNibpButton"),
  };
  const parts = nibpPartsOf(view, MONITOR_BOX, labels);
  return [...parts.texts.map(boxOfPart), ...parts.bars.map(boxOfBar), ...shellBoxes(MONITOR_BOX)];
}

/** The left and the right edge of a set of bars. */
interface BarEdges {
  readonly left: number;
  readonly right: number;
}

/** The edges of the bars of one position. */
function edgesOf(bars: readonly NibpBar[], position: NibpBar["position"]): BarEdges {
  const own = bars.filter((bar) => bar.position === position);
  return {
    left: Math.min(...own.map((bar) => bar.x)),
    right: Math.max(...own.map((bar) => bar.x + bar.width)),
  };
}

/** Every box lies inside the block and no two share area. */
function expectClearParts(boxes: readonly Box[], locale: string): void {
  for (const [index, first] of boxes.entries()) {
    const label = `${locale} ${String(index)}`;
    expect(first.left, label).toBeGreaterThanOrEqual(MONITOR_BOX.left);
    expect(first.right, label).toBeLessThanOrEqual(MONITOR_BOX.right);
    expect(first.top, label).toBeGreaterThanOrEqual(MONITOR_BOX.top);
    expect(first.bottom, label).toBeLessThanOrEqual(MONITOR_BOX.bottom + 1);
    for (const second of boxes.slice(index + 1)) {
      expect(overlapsArea(first, second), `${locale} ${JSON.stringify([first, second])}`).toBe(
        false,
      );
    }
  }
}

/** The widest values the block shows. */
const WIDEST: Partial<NibpView> = {
  shown: { systolic: 280, diastolic: 250, mean: 260 },
  resultEpochMs: Date.UTC(2020, 7, 14, 23, 59),
  prompt: false,
};

describe("MonitorD3 NIBP block geometry (D3-SCR-125, OQ-2436)", () => {
  it.each([
    ["the widest result", WIDEST],
    ["the widest result while Cuff 280 shows", { ...WIDEST, cuffMmHg: 280 }],
    ["no result before the first measurement", viewOf()],
    ["no result with Cuff 280", viewOf({ cuffMmHg: 280 })],
    ["a result and Auto", { ...WIDEST, modeText: "auto" as const }],
    ["a failure after a result", { resultEpochMs: WIDEST.resultEpochMs, prompt: false }],
  ])(
    "D3-SCR-125 D3-NBP-001 D3-NBP-003 %s: no part overlaps another and every part lies inside the block (en, cs, uk)",
    (_name, overrides) => {
      for (const locale of ["en", "cs", "uk"] as const) {
        expectClearParts(partsOf(overrides, locale), locale);
      }
    },
  );

  it("D3-SCR-125 D3-NBP-001 the digits of the systolic and diastolic are centred 11 px above the centre of the value area (y 376) and clear the time line", () => {
    const centre = valueCentreOf(MONITOR_BOX, "nibpBlock") - NIBP_VALUE_SHIFT_PX;
    expect(centre).toBe(376);
    const parts = nibpPartsOf(viewOf(WIDEST), MONITOR_BOX, LABELS_EN);
    const sysDia = parts.texts.find((part) => part.id === "nibp-sysdia");
    const time = parts.texts.find((part) => part.id === "nibp-time");
    const { heightPx } = entryOf(TYPE_CLASSES, "valueM");
    expect(sysDia?.y).toBe(centre + heightPx / 2);
    const timeTop = (time?.y ?? 0) - entryOf(TYPE_CLASSES, "topLabel").heightPx;
    expect(timeTop - (sysDia?.y ?? 0)).toBeGreaterThanOrEqual(11);
  });

  it("D3-SCR-125 D3-NBP-002 the prompt in every language ends at x 733 at the latest, left of the mean bar (x 740), and its texts stay inside the block (above the separator at y 425)", () => {
    for (const [locale, mode, cuff, prompt] of [
      ["en", "Manual", "Cuff", "Press the NIBP Button"],
      ["cs", "Ručně", "Manžeta", "Stiskněte tlačítko NIBP"],
      ["uk", "Вручну", "Манжета", "Натисніть кнопку NIBP"],
    ] as const) {
      const parts = nibpPartsOf(viewOf(), MONITOR_BOX, { mode, cuff, prompt });
      for (const part of parts.texts) {
        expect(boxOfPart(part).bottom, `${locale} ${part.id}`).toBeLessThanOrEqual(425);
      }
      const promptBox = boxOfPart(partById(parts, "nibp-prompt"));
      expect(promptBox.right, locale).toBeLessThanOrEqual(733 + 1e-9);
    }
  });

  it("D3-SCR-125 D3-NBP-003 the Cuff label of every language stands left of the pressure and clear of the previous pair", () => {
    for (const [mode, cuff] of [
      ["Manual", "Cuff"],
      ["Ručně", "Manžeta"],
      ["Вручну", "Манжета"],
    ] as const) {
      const parts = nibpPartsOf(viewOf({ ...WIDEST, cuffMmHg: 280 }), MONITOR_BOX, {
        mode,
        cuff,
        prompt: "",
      });
      const label = boxOfPart(partById(parts, "nibp-cuff-label"));
      const value = boxOfPart(partById(parts, "nibp-cuff-value"));
      expect(label.right).toBeLessThan(value.left);
      expect(value.right).toBeLessThanOrEqual(779 + 1e-9);
      const pair = boxOfPart(partById(parts, "nibp-sysdia"));
      expect(overlapsArea(pair, label)).toBe(false);
      expect(overlapsArea(pair, value)).toBe(false);
    }
  });

  it("D3-SCR-125 D3-NBP-002 the no-value bars of the systolic and diastolic stand where the digits would, the slash between them", () => {
    const parts = nibpPartsOf(viewOf(), MONITOR_BOX, LABELS_EN);
    const systolic = edgesOf(parts.bars, "systolic");
    const diastolic = edgesOf(parts.bars, "diastolic");
    const slashX = parts.texts.find((part) => part.id === "nibp-slash")?.x ?? Number.NaN;
    expect(systolic.left).toBe(535 + 40);
    expect(slashX).toBeGreaterThan(systolic.right);
    expect(diastolic.left).toBeGreaterThan(slashX);
    expect(diastolic.right).toBeLessThanOrEqual(799 - 7);
  });

  it("D3-SCR-125 D3-NBP-001 the typography classes of the parts: valueM for the pair, valueXS for the mean, valueL for the pressure, topLabel for the time, blockLabel for Cuff and the prompt", () => {
    const parts = nibpPartsOf(viewOf({ ...RESULT, cuffMmHg: 10 }), MONITOR_BOX, {
      mode: "Manual",
      cuff: "Cuff",
      prompt: "p",
    });
    const classes = Object.fromEntries(
      parts.texts.map((part): [string, TypeClass] => [part.id, part.typeClass]),
    );
    expect(classes).toEqual({
      "nibp-mode": "blockLabel",
      "nibp-sysdia": "valueS",
      "nibp-cuff-value": "valueL",
      "nibp-cuff-label": "blockLabel",
      "nibp-time": "topLabel",
    });
    const result = nibpPartsOf(viewOf(RESULT), MONITOR_BOX, LABELS_EN);
    expect(Object.fromEntries(result.texts.map((part) => [part.id, part.typeClass]))).toMatchObject(
      {
        "nibp-sysdia": "valueM",
        "nibp-mean": "valueXS",
      },
    );
  });
});
