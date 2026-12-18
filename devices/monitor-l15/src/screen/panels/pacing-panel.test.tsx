import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import {
  PACING_BODY_TOP,
  PACING_HEADER,
  PACING_LABEL,
  PACING_PANEL,
  PACING_VALUE,
  PACING_VALUE_BOX,
  valueHighlightOf,
} from "../pacing-layout.js";
import { MENU_COLOURS, PACING_COLOURS, THERAPY_COLOURS } from "../theme.js";
import { TEXT_STYLES, textWidthPx } from "../typography.js";
import { PacingPanel } from "./PacingPanel.js";

import type { PacingPanelProps } from "./PacingPanel.js";

afterEach(cleanup);

const RATE_PROPS: PacingPanelProps = {
  mode: "Demand",
  rate: "60 PPM",
  current: "0 mA",
  label: "Rate",
  value: "60 PPM",
};

function panel(props: Partial<PacingPanelProps> = {}): ReturnType<typeof render> {
  return render(() => (
    <svg>
      <PacingPanel {...RATE_PROPS} {...props} />
    </svg>
  ));
}

function attr(element: Element | null | undefined, name: string): number {
  return Number(element?.getAttribute(name));
}

/** The element, or a failure of the test when the panel did not draw it. */
function drawn(element: Element | null | undefined): Element {
  if (element === null || element === undefined) {
    throw new Error("The panel did not draw the element.");
  }
  return element;
}

describe("L15-SCR-129 L15-PAC-026 the pacing panel geometry", () => {
  it("L15-PAC-026 stands at x 164..632, y 157..425 on the 640 x 480 screen", () => {
    expect(PACING_PANEL).toEqual({ x: 164, y: 157, width: 468, height: 268 });
    expect(panel().getByTestId("pacing-panel").getAttribute("transform")).toBe(
      "translate(164 157)",
    );
    expect(PACING_PANEL.x + PACING_PANEL.width).toBe(632);
    expect(PACING_PANEL.y + PACING_PANEL.height).toBe(425);
  });

  it("L15-PAC-026 has the header bar y 157..187 and the body under the rules", () => {
    expect(PACING_HEADER.height).toBe(30);
    expect(PACING_BODY_TOP).toBe(33);
    const rects = Array.from(panel().getByTestId("pacing-panel").querySelectorAll(":scope > rect"));
    expect(rects.map((rect) => rect.getAttribute("fill"))).toEqual([
      PACING_COLOURS.frame,
      PACING_COLOURS.titleBar,
      PACING_COLOURS.titleRule,
      PACING_COLOURS.body,
    ]);
    expect(attr(rects[1], "height") + 2).toBe(30);
  });

  it("L15-PAC-026 puts the three header fields at x about 176, 400 and 625", () => {
    const view = panel();
    const [mode, rate, current] = ["Demand", "60 PPM", "0 mA"].map((text) =>
      drawn(view.getAllByText(text).at(0)),
    );
    expect(PACING_PANEL.x + PACING_HEADER.modeX).toBe(176);
    expect(PACING_PANEL.x + PACING_HEADER.rateX).toBe(400);
    expect(PACING_PANEL.x + PACING_HEADER.currentX).toBe(625);
    expect(attr(mode, "x")).toBeCloseTo(PACING_HEADER.modeX, 0);
    expect(mode?.getAttribute("text-anchor")).toBe("start");
    expect(attr(rate, "x")).toBeCloseTo(PACING_HEADER.rateX, 0);
    expect(rate?.getAttribute("text-anchor")).toBe("middle");
    expect(attr(current, "x")).toBeCloseTo(PACING_HEADER.currentX, 0);
    expect(current?.getAttribute("text-anchor")).toBe("end");
    for (const field of [mode, rate, current]) {
      expect(attr(field, "y")).toBe(PACING_HEADER.baseline);
      expect(field?.getAttribute("fill")).toBe(MENU_COLOURS.titleText);
    }
  });

  it("L15-PAC-026 centres the label in y 238..255 with dark text", () => {
    const label = panel().getByText("Rate");
    expect(attr(label, "y")).toBe(255 - 157);
    expect(PACING_LABEL.baseline).toBe(98);
    expect(attr(label, "x")).toBeCloseTo(PACING_PANEL.width / 2, 0);
    expect(label.getAttribute("text-anchor")).toBe("middle");
    expect(label.getAttribute("fill")).toBe(THERAPY_COLOURS.manualText);
    expect(TEXT_STYLES.panelLine.heightPx).toBe(255 - 238);
  });

  it("L15-PAC-026 draws the white value box at x 281..522, y 260..322", () => {
    const box = panel().getByTestId("pacing-value-box").querySelector("rect");
    expect(PACING_VALUE_BOX).toEqual({ x: 117, y: 103, width: 241, height: 62 });
    expect(attr(box, "x") + 164).toBe(281);
    expect(attr(box, "x") + attr(box, "width") + 164).toBe(522);
    expect(attr(box, "y") + 157).toBe(260);
    expect(attr(box, "y") + attr(box, "height") + 157).toBe(322);
    expect(box?.getAttribute("fill")).toBe("#FFFFFF");
  });

  it("L15-PAC-026 draws the body in the Manual body colour #707173 (OQ-144)", () => {
    expect(PACING_COLOURS.body).toBe("#707173");
    expect(PACING_COLOURS.label).toBe("#100F0D");
    expect(PACING_COLOURS.highlight).toBe(MENU_COLOURS.highlight);
  });
});

describe("L15-PAC-026 OQ-346 the blue box is as wide as its text", () => {
  it("L15-PAC-026 OQ-346 gives the width of `60 PPM` from the glyph advances and the letter spacing", () => {
    // 0.461 + 0.469 + 0.180 + 0.490 + 0.490 + 0.772 em at 44 px, plus five gaps of 0.04 em.
    const expected = (0.461 + 0.469 + 0.18 + 0.49 + 0.49 + 0.772) * 44 + 5 * 0.04 * 44;
    expect(textWidthPx("energyValue", "60 PPM")).toBeCloseTo(expected, 6);
    expect(valueHighlightOf("60 PPM").width).toBe(Math.ceil(expected));
  });

  it("L15-PAC-026 OQ-346 is narrower for `0 mA` than for `150 mA`, and both fit in the white box", () => {
    const short = valueHighlightOf("0 mA").width;
    const long = valueHighlightOf("150 mA").width;
    expect(short).toBeLessThan(long);
    expect(long).toBeLessThan(PACING_VALUE_BOX.width);
    expect(valueHighlightOf("170 PPM").width).toBeLessThan(PACING_VALUE_BOX.width);
  });

  it("L15-PAC-026 centres the blue box in the white box with the inset of the energy dialog", () => {
    const box = valueHighlightOf("60 PPM");
    expect(box.y).toBe(PACING_VALUE_BOX.y + 3);
    expect(box.height).toBe(PACING_VALUE_BOX.height - 6);
    const left = box.x - PACING_VALUE_BOX.x;
    const right = PACING_VALUE_BOX.x + PACING_VALUE_BOX.width - (box.x + box.width);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
  });

  it("L15-PAC-026 draws the blue box in the list highlight colour and the value in white bold digits", () => {
    const view = panel();
    const highlight = view.getByTestId("pacing-value-highlight");
    expect(highlight.getAttribute("fill")).toBe("#2A3686");
    expect(attr(highlight, "width")).toBe(valueHighlightOf("60 PPM").width);
    const value = view.getByTestId("pacing-value-box").querySelector("text");
    expect(value?.textContent).toBe("60 PPM");
    expect(value?.getAttribute("fill")).toBe("#FFFFFF");
    expect(value?.getAttribute("font-size")).toBe(String(TEXT_STYLES.energyValue.sizePx));
    expect(attr(value, "y")).toBe(PACING_VALUE_BOX.y + PACING_VALUE.baseline);
  });

  it("L15-PAC-026 follows the value: the box of `0 mA` differs from the box of `60 PPM`", () => {
    const view = panel({ label: "Current", value: "0 mA" });
    expect(attr(view.getByTestId("pacing-value-highlight"), "width")).toBe(
      valueHighlightOf("0 mA").width,
    );
    expect(view.getByText("Current")).toBeDefined();
  });

  it("L15-PAC-026 never gives a box wider than the white box for a long unknown text", () => {
    expect(valueHighlightOf("0".repeat(40)).width).toBe(PACING_VALUE_BOX.width);
  });
});

describe("SC-050 SC-051 SC-052 the texts", () => {
  it("SC-050 L15-PAC-026 shows `Demand 60 PPM 0 mA` in the header and `Rate` over `60 PPM`", () => {
    const view = panel();
    expect(view.getByTestId("pacing-panel").textContent).toBe("Demand60 PPM0 mARate60 PPM");
  });

  it("SC-051 L15-PAC-027 shows `Current` over `0 mA`", () => {
    const view = panel({ label: "Current", value: "0 mA" });
    expect(view.getByTestId("pacing-panel").textContent).toBe("Demand60 PPM0 mACurrent0 mA");
  });

  it("SC-052 L15-PAC-028 shows `Paused 80 PPM` in the rate field", () => {
    const view = panel({ rate: "Paused 80 PPM", current: "70 mA", mode: "Non-Demand" });
    expect(view.getByTestId("pacing-panel").textContent).toBe(
      "Non-DemandPaused 80 PPM70 mARate60 PPM",
    );
  });
});
