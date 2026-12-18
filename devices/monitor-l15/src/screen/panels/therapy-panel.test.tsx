import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { MESSAGE_ROWS } from "../layout.js";
import { MENU_PANEL } from "../panel-layout.js";
import { MENU_COLOURS, THERAPY_COLOURS } from "../theme.js";
import { TORSO_STROKES } from "../therapy-drawings.js";
import {
  CHARGE_BAR,
  PICTURE_FIELD,
  ENERGY_BOX,
  SHOCK_BOX,
  SHOCK_COUNTER,
  SYMBOL_BOLT,
  THERAPY_BODY,
  THERAPY_LINES,
  THERAPY_PANEL,
} from "../therapy-layout.js";
import { TEXT_STYLES } from "../typography.js";
import { ChargeBar } from "./ChargeBar.js";
import { ShockSymbolBox } from "./ShockSymbolBox.js";
import { TherapyPanel } from "./TherapyPanel.js";

import type { TherapyPanelProps } from "./TherapyPanel.js";
import type { JSX } from "solid-js";

afterEach(cleanup);

function inSvg(content: () => JSX.Element): ReturnType<typeof render> {
  return render(() => <svg>{content()}</svg>);
}

function panel(props: Partial<TherapyPanelProps> = {}): ReturnType<typeof render> {
  return inSvg(() => <TherapyPanel title="Manual Mode" mode="manual" shockCount={0} {...props} />);
}

function fills(view: ReturnType<typeof render>): readonly (string | null)[] {
  return Array.from(view.getByTestId("menu-panel").querySelectorAll("rect")).map((rect) =>
    rect.getAttribute("fill"),
  );
}

describe("TherapyPanel body", () => {
  it("L15-SCR-128 L15-MAN-019 OQ-144 draws the Manual Mode body medium grey with dark text", () => {
    const view = panel({ lines: ["Connect cable"] });
    expect(fills(view)[1]).toBe(THERAPY_COLOURS.manualBody);
    expect(view.getByText("Connect cable").getAttribute("fill")).toBe(MENU_COLOURS.text);
    expect(THERAPY_COLOURS.manualBody).toBe("#707173");
    expect(MENU_COLOURS.text).toBe("#100F0D");
    expect(MENU_COLOURS.confirmBody).toBe("#A5A6A4");
  });

  it("L15-SCR-128 OQ-282 sets the Manual Mode lines in the regular condensed face, the title in the menu title style", () => {
    const view = inSvg(() => (
      <TherapyPanel
        title="Manual Mode"
        mode="manual"
        shockCount={0}
        lines={["Push SHOCK button!"]}
        timer="1:58"
      />
    ));
    const line = view.getByText("Push SHOCK button!");
    expect(TEXT_STYLES.panelLine.face).toBe("medium");
    expect(line.getAttribute("font-size")).toBe(String(TEXT_STYLES.panelLine.sizePx));
    expect(line.getAttribute("class")).not.toBe(view.getByText("1:58").getAttribute("class"));
    expect(line.getAttribute("fill")).toBe("#100F0D");
    expect(view.getByText("Manual Mode").getAttribute("font-size")).toBe(
      String(TEXT_STYLES.menuTitle.sizePx),
    );
  });

  it("L15-SCR-128 OQ-282 centres the lines on the shares of the body height", () => {
    const bodyHeight = THERAPY_BODY.bottom - THERAPY_BODY.top;
    const share = (baseline: number): number =>
      (baseline - TEXT_STYLES.panelLine.heightPx / 2 - THERAPY_BODY.top) / bodyHeight;
    expect(share(THERAPY_LINES.upper)).toBeCloseTo(0.12, 2);
    expect(share(THERAPY_LINES.upper + THERAPY_LINES.pitch)).toBeCloseTo(0.25, 1);
    expect(share(THERAPY_LINES.bottom)).toBeCloseTo(0.92, 2);
    expect(share(THERAPY_LINES.charging)).toBeCloseTo(0.25, 2);
    expect(share(THERAPY_LINES.bottomCharging)).toBeCloseTo(0.94, 2);
    expect(share(THERAPY_LINES.single)).toBeCloseTo(0.45, 2);
    expect(share(THERAPY_LINES.prompt)).toBeCloseTo(0.24, 2);
  });

  it("L15-MAN-010 OQ-282 spans the charge bar from 0.31 to 0.42 of the body height", () => {
    const bodyHeight = THERAPY_BODY.bottom - THERAPY_BODY.top;
    expect((CHARGE_BAR.top - THERAPY_BODY.top) / bodyHeight).toBeCloseTo(0.31, 2);
    expect((CHARGE_BAR.top + CHARGE_BAR.height - THERAPY_BODY.top) / bodyHeight).toBeCloseTo(
      0.42,
      1,
    );
  });

  it("L15-SCR-128 draws the AED Mode body dark with white text", () => {
    const view = inSvg(() => (
      <TherapyPanel title="AED Mode" mode="aed" shockCount={0} lines={["Start CPR"]} />
    ));
    expect(fills(view)[1]).toBe("#555658");
    expect(view.getByText("Start CPR").getAttribute("fill")).toBe("#FFFFFF");
  });

  it("L15-SCR-128 OQ-282 centres the lines in the panel and gives the next the 30 px pitch", () => {
    const view = panel({ lines: ["First", "Second"], firstBaseline: 62 });
    const first = view.getByText("First");
    const second = view.getByText("Second");
    expect(first.getAttribute("text-anchor")).toBe("middle");
    expect(Number(second.getAttribute("y")) - Number(first.getAttribute("y"))).toBe(30);
  });

  it("L15-MAN-019 L15-SCR-020 ends the panel at the top of message row 1 so that no message row overlaps it", () => {
    const view = panel({ lines: ["Connect cable"] });
    const frame = view.getByTestId("menu-panel").querySelector("rect");
    expect(Number(frame?.getAttribute("height"))).toBe(THERAPY_PANEL.height);
    expect(THERAPY_PANEL.y + THERAPY_PANEL.height).toBe(MESSAGE_ROWS.upper.y);
    expect(THERAPY_PANEL.y + THERAPY_PANEL.height).toBeLessThanOrEqual(MESSAGE_ROWS.lower.y);
    expect(THERAPY_BODY.bottom).toBe(THERAPY_PANEL.height - 2);
  });

  it("L15-SCR-128 shows a large timer of 68 px bold under the lines", () => {
    const view = inSvg(() => (
      <TherapyPanel title="AED Mode" mode="aed" shockCount={0} lines={["Start CPR"]} timer="1:58" />
    ));
    const timer = view.getByText("1:58");
    expect(timer.getAttribute("font-size")).toBe("68");
    expect(timer.getAttribute("y")).toBe(String(THERAPY_LINES.timer));
  });

  it("L15-SCR-128 shows a bottom line", () => {
    const view = panel({ bottom: "To cancel, push Speed Dial" });
    expect(view.getByText("To cancel, push Speed Dial").getAttribute("y")).toBe(
      String(THERAPY_LINES.bottom),
    );
  });
});

describe("TherapyPanel shock counter", () => {
  it("L15-MAN-023 shows no counter at 0 shocks", () => {
    expect(panel().queryByTestId("shock-counter")).toBeNull();
  });

  it("L15-MAN-023 shows a yellow bolt and the number at the right end of the title", () => {
    const view = panel({ shockCount: 3 });
    const counter = view.getByTestId("shock-counter");
    expect(counter.textContent).toBe("3");
    expect(counter.querySelector("polygon")?.getAttribute("fill")).toBe("#ECEE27");
    expect(counter.querySelector("text")?.getAttribute("text-anchor")).toBe("end");
    expect(SHOCK_COUNTER.boltX + 35).toBe(SHOCK_COUNTER.numberRight + 0);
  });
});

describe("ChargeBar", () => {
  it("L15-SCR-128 draws the frame at panel x 67..359, 26 px high", () => {
    const rects = inSvg(() => <ChargeBar fraction={0} />)
      .getByTestId("charge-bar")
      .querySelectorAll("rect");
    const frame = rects[0];
    expect(frame?.getAttribute("x")).toBe("67");
    expect(Number(frame?.getAttribute("x")) + Number(frame?.getAttribute("width"))).toBe(359);
    expect(frame?.getAttribute("height")).toBe("26");
    expect(CHARGE_BAR.x + CHARGE_BAR.width).toBe(359);
  });

  it("L15-SCR-128 fills from the left in the fill colour with a light top line", () => {
    const view = inSvg(() => <ChargeBar fraction={0.5} />);
    const rects = view.getByTestId("charge-bar").querySelectorAll("rect");
    expect(rects[1]?.getAttribute("fill")).toBe("#100F0D");
    expect(rects[2]?.getAttribute("fill")).toBe("#F46A17");
    expect(rects[2]?.getAttribute("x")).toBe(rects[1]?.getAttribute("x"));
    expect(rects[2]?.getAttribute("width")).toBe(String(Math.floor(288 * 0.5)));
    expect(rects[3]?.getAttribute("fill")).toBe("#FCCF9A");
    expect(rects[3]?.getAttribute("height")).toBe("2");
  });

  it("L15-SCR-128 shows an empty bar at 0 and a full bar at 1", () => {
    const empty = inSvg(() => <ChargeBar fraction={0} />).getByTestId("charge-fill");
    expect(empty.getAttribute("width")).toBe("0");
    cleanup();
    const full = inSvg(() => <ChargeBar fraction={1} />).getByTestId("charge-fill");
    expect(full.getAttribute("width")).toBe("288");
  });

  it("L15-MAN-010 shows the running value right of the bar", () => {
    const view = panel({ chargeBar: { fraction: 0.5, label: "100J" } });
    const label = view.getByText("100J");
    expect(Number(label.getAttribute("x"))).toBeGreaterThanOrEqual(359);
  });
});

/** The measures of the dark triangle. */
interface TriangleMeasures {
  readonly width: number;
  readonly height: number;
  readonly topY: number;
  readonly tipY: number;
}

function triangleOf(view: ReturnType<typeof render>): TriangleMeasures {
  const points = (view.getByTestId("shock-triangle").getAttribute("points") ?? "")
    .split(" ")
    .map((point) => point.split(",").map(Number));
  const xs = points.map((point) => point[0] ?? 0);
  const ys = points.map((point) => point[1] ?? 0);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    topY: Math.min(...ys),
    tipY: Math.max(...ys),
  };
}

describe("ShockSymbolBox", () => {
  it("L15-MAN-014 OQ-144 draws a white box with the dark triangle above the pinkish red symbol with a white bolt", () => {
    const view = inSvg(() => <ShockSymbolBox triangleOn />);
    const box = view.getByTestId("shock-symbol-box");
    expect(box.querySelector("rect")?.getAttribute("fill")).toBe("#FFFFFF");
    const triangle = view.getByTestId("shock-triangle");
    const symbol = view.getByTestId("shock-symbol");
    expect(triangle.getAttribute("fill")).toBe(THERAPY_COLOURS.triangle);
    expect(symbol.getAttribute("fill")).toBe("#EF4B5F");
    expect(box.querySelectorAll("polygon")[1]?.getAttribute("fill")).toBe("#FFFFFF");
  });

  it("L15-SCR-128 OQ-144 gives the box 88 % of the panel width, centred, and 0.31..0.82 of the body height", () => {
    const view = inSvg(() => <ShockSymbolBox triangleOn />);
    const rect = view.getByTestId("shock-symbol-box").querySelector("rect");
    const width = Number(rect?.getAttribute("width"));
    const x = Number(rect?.getAttribute("x"));
    expect(width / MENU_PANEL.width).toBeCloseTo(0.88, 2);
    expect(x + width / 2).toBeCloseTo(MENU_PANEL.width / 2, 0);
    const top = Number(rect?.getAttribute("y"));
    const bodyHeight = THERAPY_BODY.bottom - THERAPY_BODY.top;
    expect((top - THERAPY_BODY.top) / bodyHeight).toBeCloseTo(0.31, 2);
    expect(
      (top + Number(rect?.getAttribute("height")) - THERAPY_BODY.top) / bodyHeight,
    ).toBeCloseTo(0.82, 2);
  });

  it("L15-SCR-128 OQ-144 draws a flat triangle and a 12 % symbol 4 px below its tip, both centred in the box", () => {
    const view = inSvg(() => <ShockSymbolBox triangleOn />);
    const symbol = view.getByTestId("shock-symbol");
    const triangle = triangleOf(view);
    const radius = Number(symbol.getAttribute("r"));
    const centreY = Number(symbol.getAttribute("cy"));
    expect(triangle.width / MENU_PANEL.width).toBeCloseTo(0.1, 2);
    expect(triangle.height / triangle.width).toBeCloseTo(1 / 3, 1);
    expect(centreY - radius - triangle.tipY).toBe(4);
    expect((2 * radius) / MENU_PANEL.width).toBeCloseTo(0.12, 2);
    const topMargin = triangle.topY - SHOCK_BOX.top;
    const bottomMargin = SHOCK_BOX.top + SHOCK_BOX.height - (centreY + radius);
    expect(Math.abs(topMargin - bottomMargin)).toBeLessThanOrEqual(1);
  });

  it("L15-SCR-128 OQ-144 draws the bolt of the SHOCK button, 60 % of the circle height, with a hook", () => {
    expect(SYMBOL_BOLT.height / (2 * SHOCK_BOX.symbol.radius)).toBeCloseTo(0.6, 1);
    expect(SYMBOL_BOLT.points.split(" ").length).toBeGreaterThanOrEqual(10);
  });

  it("L15-MAN-014 hides the triangle in its off phase", () => {
    const view = inSvg(() => <ShockSymbolBox triangleOn={false} />);
    expect(view.getByTestId("shock-triangle").getAttribute("data-on")).toBe("false");
    expect(view.getByTestId("shock-triangle").getAttribute("opacity")).toBe("0");
  });
});

describe("TherapyPanel energy box", () => {
  it("L15-MAN-004 OQ-282 shows a white box of 51 % of the panel width, 13 % of it high, without a frame", () => {
    const view = panel({ energyBox: { value: "200 J" } });
    const box = view.getByTestId("energy-box").querySelector("rect");
    const width = Number(box?.getAttribute("width"));
    expect(width / MENU_PANEL.width).toBeCloseTo(0.51, 2);
    expect(Number(box?.getAttribute("height")) / MENU_PANEL.width).toBeCloseTo(0.13, 2);
    expect(Number(box?.getAttribute("x")) + width / 2).toBeCloseTo(MENU_PANEL.width / 2, 0);
    expect(box?.getAttribute("fill")).toBe("#FFFFFF");
    expect(box?.getAttribute("stroke")).toBeNull();
    const bodyHeight = THERAPY_BODY.bottom - THERAPY_BODY.top;
    expect((Number(box?.getAttribute("y")) - THERAPY_BODY.top) / bodyHeight).toBeCloseTo(0.3, 2);
  });

  it("L15-MAN-004 OQ-282 puts the menu highlight 56 % of the box wide, centred, inset 3 px top and bottom", () => {
    const view = panel({ energyBox: { value: "200 J" } });
    const box = view.getByTestId("energy-box").querySelector("rect");
    const highlight = view.getByTestId("energy-highlight");
    const boxWidth = Number(box?.getAttribute("width"));
    const width = Number(highlight.getAttribute("width"));
    expect(width / boxWidth).toBeCloseTo(0.56, 2);
    expect(Number(highlight.getAttribute("x")) + width / 2).toBeCloseTo(MENU_PANEL.width / 2, 0);
    expect(Number(highlight.getAttribute("y")) - Number(box?.getAttribute("y"))).toBe(3);
    expect(Number(box?.getAttribute("height")) - Number(highlight.getAttribute("height")) - 6).toBe(
      0,
    );
    expect(highlight.getAttribute("fill")).toBe(MENU_COLOURS.highlight);
    expect(MENU_COLOURS.highlight).toBe("#2A3686");
  });

  it("L15-MAN-004 OQ-282 sets the white value in bold digits 50 % of the box height", () => {
    const view = panel({ lines: ["Select Biphasic Energy"], energyBox: { value: "200 J" } });
    const value = view.getByText("200 J");
    expect(TEXT_STYLES.energyValue.face).toBe("bold");
    expect(value.getAttribute("fill")).toBe("#FFFFFF");
    expect(TEXT_STYLES.energyValue.heightPx / ENERGY_BOX.height).toBeCloseTo(0.5, 2);
    expect(value.getAttribute("font-size")).toBe(String(TEXT_STYLES.energyValue.sizePx));
    expect(TEXT_STYLES.energyValue.sizePx).toBeGreaterThan(TEXT_STYLES.panelLine.sizePx);
  });
});

describe("TherapyPanel pictures", () => {
  it("L15-MAN-011 draws the torso with two red pads that alternate between outline and fill", () => {
    const on = panel({ picture: { kind: "electrodes", flashOn: true } });
    const pads = on.getAllByTestId("electrode-pad");
    expect(pads).toHaveLength(2);
    expect(pads.map((pad) => pad.getAttribute("fill"))).toEqual(["#EF4B5F", "#EF4B5F"]);
    cleanup();
    const off = panel({ picture: { kind: "electrodes", flashOn: false } });
    expect(off.getAllByTestId("electrode-pad").map((pad) => pad.getAttribute("fill"))).toEqual([
      "#FFFFFF",
      "#FFFFFF",
    ]);
  });

  it("L15-MAN-011 OQ-282 draws the torso in #3A3A3A round-capped lines of 2.5 px and the light plug", () => {
    const view = panel({ picture: { kind: "electrodes", flashOn: true } });
    const strokes = view.getAllByTestId("torso-stroke");
    expect(strokes).toHaveLength(TORSO_STROKES.length);
    for (const stroke of strokes) {
      expect(stroke.getAttribute("stroke")).toBe("#3A3A3A");
      expect(stroke.getAttribute("stroke-width")).toBe("2.5");
      expect(stroke.getAttribute("stroke-linecap")).toBe("round");
      expect(stroke.getAttribute("fill")).toBe("none");
    }
    expect(view.getByTestId("cable-plug").getAttribute("fill")).toBe("#C0C4D8");
  });

  it("L15-MAN-011 OQ-282 places the pads over the lines at the fractions of the field", () => {
    const view = panel({ picture: { kind: "electrodes", flashOn: true } });
    const [padA, padB] = view.getAllByTestId("electrode-pad");
    const [width, height] = [PICTURE_FIELD.width, PICTURE_FIELD.height];
    expect(Number(padA?.getAttribute("x")) / width).toBeCloseTo(0.32, 2);
    expect(Number(padA?.getAttribute("y")) / height).toBeCloseTo(0.28, 2);
    expect(Number(padA?.getAttribute("height")) / height).toBeCloseTo(0.32, 2);
    expect(Number(padB?.getAttribute("x")) / width).toBeCloseTo(0.53, 2);
    expect(Number(padB?.getAttribute("y")) / height).toBeCloseTo(0.6, 2);
    expect(Number(padB?.getAttribute("rx")) / Number(padB?.getAttribute("width"))).toBeCloseTo(
      0.45,
      2,
    );
    const field = view.getByTestId("picture-field");
    const children = Array.from(field.children);
    expect(children.indexOf(padA as Element)).toBeGreaterThan(
      children.indexOf(view.getAllByTestId("torso-stroke")[0] as Element),
    );
  });

  it("L15-MAN-011 L15-MAN-017 OQ-282 makes the white field 87 % of the panel width, centred, 26 % of it high", () => {
    const view = panel({ picture: { kind: "electrodes", flashOn: true } });
    const field = view.getByTestId("picture-field");
    const rect = field.querySelector("rect");
    expect(rect?.getAttribute("fill")).toBe("#FFFFFF");
    const width = Number(rect?.getAttribute("width"));
    const height = Number(rect?.getAttribute("height"));
    expect(width / MENU_PANEL.width).toBeCloseTo(0.87, 2);
    expect(height / MENU_PANEL.width).toBeCloseTo(0.26, 2);
    expect(width / height).toBeGreaterThan(3.2);
    expect(width / height).toBeLessThan(3.5);
    expect(PICTURE_FIELD.x + width / 2).toBeCloseTo(MENU_PANEL.width / 2, 0);
    expect(field.getAttribute("transform")).toBe(
      `translate(${String(PICTURE_FIELD.x)} ${String(PICTURE_FIELD.y)})`,
    );
  });

  it("L15-MAN-011 L15-MAN-017 OQ-282 puts the field between about 0.31 and 0.83 of the body height", () => {
    const bodyHeight = THERAPY_BODY.bottom - THERAPY_BODY.top;
    const top = (PICTURE_FIELD.y - THERAPY_BODY.top) / bodyHeight;
    const bottom = (PICTURE_FIELD.y + PICTURE_FIELD.height - THERAPY_BODY.top) / bodyHeight;
    expect(top).toBeGreaterThan(0.28);
    expect(top).toBeLessThan(0.33);
    expect(bottom).toBeGreaterThan(0.81);
    expect(bottom).toBeLessThan(0.87);
  });

  it("L15-MAN-017 OQ-282 OQ-289 draws the connector as a steady red disc and flashes only the arrow", () => {
    const on = panel({ picture: { kind: "cable", flashOn: true } });
    expect(on.getByTestId("connector").getAttribute("fill")).toBe("#EF4B5F");
    expect(on.getByTestId("cable-arrow").getAttribute("opacity")).toBe("1");
    cleanup();
    const off = panel({ picture: { kind: "cable", flashOn: false } });
    expect(off.getByTestId("cable-arrow").getAttribute("opacity")).toBe("0");
    expect(off.getByTestId("connector").getAttribute("fill")).toBe("#EF4B5F");
    expect(off.getByTestId("connector").getAttribute("opacity")).toBeNull();
  });

  it("L15-MAN-017 OQ-282 draws the screen frame filled grey-blue and the thick bar in black", () => {
    const view = panel({ picture: { kind: "cable", flashOn: true } });
    const field = view.getByTestId("picture-field");
    const rects = Array.from(field.querySelectorAll("rect"));
    const screen = rects.find((rect) => rect.getAttribute("fill") === "#A3A9C2");
    expect(screen?.getAttribute("stroke")).toBe("#000000");
    expect(screen?.getAttribute("stroke-width")).toBe("8");
    const bar = view.getByTestId("device-bar");
    expect(bar.getAttribute("fill")).toBe("#000000");
    expect(Number(bar.getAttribute("x")) / PICTURE_FIELD.width).toBeCloseTo(0.39, 2);
    expect(Number(bar.getAttribute("y")) / PICTURE_FIELD.height).toBeCloseTo(0.88, 2);
    expect(Number(bar.getAttribute("height")) / PICTURE_FIELD.height).toBeCloseTo(0.07, 2);
  });

  it("L15-MAN-017 OQ-282 draws the handle, the body and the left inner panel with their strokes", () => {
    const view = panel({ picture: { kind: "cable", flashOn: true } });
    const rects = Array.from(view.getByTestId("picture-field").querySelectorAll("rect"));
    const widths = rects.map((rect) => rect.getAttribute("stroke-width"));
    expect(widths).toEqual(expect.arrayContaining(["6", "8", "3", "2"]));
    const handle = rects.find((rect) => rect.getAttribute("stroke-width") === "6");
    expect(Number(handle?.getAttribute("x")) / PICTURE_FIELD.width).toBeCloseTo(0.41, 2);
    expect(Number(handle?.getAttribute("y")) / PICTURE_FIELD.height).toBeCloseTo(0.06, 2);
    const body = rects.find((rect) => rect.getAttribute("stroke-width") === "3");
    expect(Number(body?.getAttribute("width")) / PICTURE_FIELD.width).toBeCloseTo(0.3, 2);
    expect(Number(body?.getAttribute("height")) / PICTURE_FIELD.height).toBeCloseTo(0.73, 2);
    expect(view.getByTestId("device-notch").getAttribute("d")).toMatch(/^M.*C/);
  });

  it("L15-MAN-017 OQ-282 puts the connector disc at (0.613, 0.86), radius 0.015 of the width, 1.5 px black outline", () => {
    const view = panel({ picture: { kind: "cable", flashOn: true } });
    const disc = view.getByTestId("connector");
    expect(Number(disc.getAttribute("cx")) / PICTURE_FIELD.width).toBeCloseTo(0.613, 3);
    expect(Number(disc.getAttribute("cy")) / PICTURE_FIELD.height).toBeCloseTo(0.86, 2);
    expect(Number(disc.getAttribute("r")) / PICTURE_FIELD.width).toBeCloseTo(0.015, 3);
    expect(disc.getAttribute("stroke")).toBe("#000000");
    expect(disc.getAttribute("stroke-width")).toBe("1.5");
    expect(view.queryByTestId("connector-dot")).toBeNull();
  });

  it("L15-MAN-017 OQ-282 draws the small red arrow at x 0.67..0.71, 0.09 high, on the connector height", () => {
    const view = panel({ picture: { kind: "cable", flashOn: true } });
    const arrow = view.getByTestId("cable-arrow");
    const values = (arrow.getAttribute("d") ?? "")
      .replace(/[MLZ]/g, " ")
      .trim()
      .split(/\s+/)
      .map(Number);
    const xs = values.filter((_, index) => index % 2 === 0);
    const ys = values.filter((_, index) => index % 2 === 1);
    expect(Math.min(...xs) / PICTURE_FIELD.width).toBeCloseTo(0.67, 2);
    expect(Math.max(...xs) / PICTURE_FIELD.width).toBeCloseTo(0.71, 2);
    expect((Math.max(...ys) - Math.min(...ys)) / PICTURE_FIELD.height).toBeCloseTo(0.09, 2);
    expect((Math.max(...ys) + Math.min(...ys)) / 2 / PICTURE_FIELD.height).toBeCloseTo(0.86, 2);
    expect(arrow.getAttribute("fill")).toBe("#EF4B5F");
  });
});
