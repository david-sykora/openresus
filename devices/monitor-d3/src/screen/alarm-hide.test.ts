import { describe, expect, it } from "vitest";

import { NO_NIBP_VIEW } from "./block-model.js";
import { boxOf } from "./layout.js";
import { digitsWidthOf } from "./nibp-metrics.js";
import { NO_NIBP_HIDE, nibpPartsOf } from "./nibp-parts.js";

import type { NibpView } from "../nibp/nibp-view.js";
import type { NibpHide, NibpPartText } from "./nibp-parts.js";

const BOX = boxOf(535, 330, 799, 424);
const LABELS = { mode: "Manual", cuff: "Cuff", prompt: "" };
const VIEW: NibpView = {
  ...NO_NIBP_VIEW,
  shown: { systolic: 120, diastolic: 80, mean: 93 },
  resultEpochMs: 0,
  prompt: false,
};

const textsOf = (hide: NibpHide = NO_NIBP_HIDE): readonly NibpPartText[] =>
  nibpPartsOf(VIEW, BOX, LABELS, hide).texts.filter((part) =>
    ["nibp-sysdia", "nibp-mean"].includes(part.id),
  );

describe("MonitorD3 NIBP block: the not drawn phase of a flashing part (D3-ALM-105, D3-ALM-106)", () => {
  it("D3-ALM-105 D3-ALM-106 nothing hidden draws the pair and the mean as before", () => {
    expect(textsOf().map((part) => part.text)).toEqual(["120 /80", "(93)"]);
  });

  it("D3-ALM-106 the systolic part hidden leaves the diastolic part where it was (tabular digits), the diastolic part hidden leaves the systolic one", () => {
    const [pair] = textsOf();
    const [hiddenSys] = textsOf({ ...NO_NIBP_HIDE, sys: true });
    expect(hiddenSys?.text).toBe(" /80");
    expect(hiddenSys?.x).toBeCloseTo((pair?.x ?? 0) + digitsWidthOf(3, "valueM"), 6);
    expect(hiddenSys?.y).toBe(pair?.y);
    const [hiddenDia] = textsOf({ ...NO_NIBP_HIDE, dia: true });
    expect(hiddenDia).toMatchObject({ text: "120 /", x: pair?.x, y: pair?.y });
  });

  it("D3-ALM-106 both parts hidden leave no pair, the mean hidden leaves the pair", () => {
    expect(textsOf({ ...NO_NIBP_HIDE, sys: true, dia: true }).map((part) => part.id)).toEqual([
      "nibp-mean",
    ]);
    expect(textsOf({ ...NO_NIBP_HIDE, mean: true }).map((part) => part.text)).toEqual(["120 /80"]);
  });
});
