import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { SOFT_LABEL_CORNERS, SOFT_LABEL_LINE_PITCH, SOFT_LABEL_SLOTS } from "./layout.js";
import {
  FULL,
  HIGH,
  allByTestId,
  byTestId,
  markupOf,
  numberAttribute,
} from "./screen.test-support.js";
import { SoftKeyLabel, SoftKeyLabels, labelBaselinesOf } from "./SoftKeyLabels.js";
import { boxOfCornerPath, cornerRadiiOfPath } from "./svg-geometry.test-support.js";

import type { PaletteColours } from "./palette.js";
import type {
  SoftGlyphProps,
  SoftLabelStyle,
  SoftLabelView,
  SoftLabelViews,
} from "./screen-views.js";
import type { Component } from "solid-js";

afterEach(cleanup);

const [SLOT_ONE, SLOT_TWO, SLOT_THREE] = SOFT_LABEL_SLOTS;

function renderLabel(label: SoftLabelView, colours: PaletteColours = FULL): HTMLElement {
  return render(() => (
    <svg>
      <SoftKeyLabel box={SLOT_ONE} label={label} colours={colours} />
    </svg>
  )).container;
}

describe("MonitorD3 soft-key labels", () => {
  it("D3-SCR-053 the three slots are x 464..565, 579..680 and 694..795, all y 431..476, drawn as paths with the top corners rounded by 5 px and square bottom corners", () => {
    const labels: SoftLabelViews = [
      { kind: "text", style: "default", text: "A" },
      { kind: "text", style: "default", text: "B" },
      { kind: "text", style: "default", text: "C" },
    ];
    const root = render(() => (
      <svg>
        <SoftKeyLabels labels={labels} colours={FULL} />
      </svg>
    )).container;
    const fills = allByTestId(root, "soft-label-fill");
    const paths = fills.map((fill) => fill.getAttribute("d") ?? "");
    expect(fills.map((fill) => fill.tagName.toLowerCase())).toEqual(["path", "path", "path"]);
    expect(paths.map(boxOfCornerPath)).toEqual([...SOFT_LABEL_SLOTS]);
    expect(paths.map(cornerRadiiOfPath)).toEqual([
      { top: 5, bottom: 0 },
      { top: 5, bottom: 0 },
      { top: 5, bottom: 0 },
    ]);
    expect(SOFT_LABEL_CORNERS).toEqual({ top: 5, bottom: 0 });
    expect(paths[0]).toBe("M464 436 A5 5 0 0 1 469 431 H561 A5 5 0 0 1 566 436 V477 H464 Z");
    expect(SLOT_ONE).toEqual({ left: 464, top: 431, right: 565, bottom: 476 });
    expect([SLOT_TWO.left, SLOT_THREE.left]).toEqual([579, 694]);
  });

  it("D3-SCR-054 the label text is centred in its slot in the class softKey: x 514.5 and the cap middle at the slot middle", () => {
    const root = renderLabel({ kind: "text", style: "default", text: "Freeze" });
    const text = byTestId(root, "soft-label-text");
    expect(text.textContent).toBe("Freeze");
    expect(text.getAttribute("text-anchor")).toBe("middle");
    expect(text.getAttribute("x")).toBe("515");
    expect(numberAttribute(text, "y")).toBe(454 + 7);
    expect(text.getAttribute("data-type")).toBe("softKey");
  });

  it("D3-SCR-054 a two-line label is two centred lines 23 px apart, centred as a block: cap tops 435.5 and 458.5", () => {
    const root = renderLabel({ kind: "text", style: "default", text: "Pause for\nCPR" });
    const lines = allByTestId(root, "soft-label-text");
    expect(SOFT_LABEL_LINE_PITCH).toBe(23);
    expect(lines.map((line) => line.textContent)).toEqual(["Pause for", "CPR"]);
    expect(lines.map((line) => numberAttribute(line, "y"))).toEqual([449.5, 472.5]);
    expect(lines.map((line) => numberAttribute(line, "y") - 14)).toEqual([435.5, 458.5]);
    expect(lines.map((line) => line.getAttribute("x"))).toEqual(["515", "515"]);
    expect(labelBaselinesOf(SLOT_ONE, 2)).toEqual([449.5, 472.5]);
    expect(labelBaselinesOf(SLOT_ONE, 1)).toEqual([461]);
    expect(labelBaselinesOf(SLOT_ONE, 3)).toEqual([438, 461, 484]);
  });

  const STYLES: readonly (readonly [SoftLabelStyle, keyof PaletteColours, keyof PaletteColours])[] =
    [
      ["default", "softKeyFill", "softKeyText"],
      ["sync", "softKeySyncFill", "softKeySyncText"],
      ["selected", "softKeySelectedFill", "softKeySelectedText"],
    ];

  it.each(STYLES)(
    "D3-SCR-055 the style %s is filled %s with its text in %s",
    (style, fill, text) => {
      const root = renderLabel({ kind: "text", style, text: "Enter Sync" });
      const colours = new Map(Object.entries(FULL));
      expect(byTestId(root, "soft-label-fill").getAttribute("fill")).toBe(colours.get(fill));
      expect(byTestId(root, "soft-label-text").getAttribute("fill")).toBe(colours.get(text));
      expect(byTestId(root, "soft-label").getAttribute("data-style")).toBe(style);
    },
  );

  it("D3-SCR-055 only the selected style has a 3 px outline in softKeySelectedEdge on its outer edge that follows the shape: rounded top corners, square bottom corners", () => {
    const selected = renderLabel({ kind: "text", style: "selected", text: "Confirm" });
    const edge = byTestId(selected, "soft-label-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.softKeySelectedEdge);
    expect(edge.getAttribute("stroke-width")).toBe("3");
    expect(edge.getAttribute("fill")).toBe("none");
    expect(edge.getAttribute("d")).toBe(
      "M465.5 436 A3.5 3.5 0 0 1 469 432.5 H561 A3.5 3.5 0 0 1 564.5 436 V475.5 H465.5 Z",
    );
    expect(cornerRadiiOfPath(edge.getAttribute("d") ?? "")).toEqual({ top: 3.5, bottom: 0 });
    cleanup();
    expect(
      allByTestId(
        renderLabel({ kind: "text", style: "default", text: "Cancel" }),
        "soft-label-edge",
      ),
    ).toHaveLength(0);
  });

  it("D3-SCR-055 a blank label draws nothing: the slot shows the background", () => {
    const root = renderLabel({ kind: "blank" });
    expect(root.querySelectorAll("rect, text, g")).toHaveLength(0);
    expect(allByTestId(root, "soft-label-fill")).toHaveLength(0);
  });

  it("D3-SCR-056 an icon label is drawn in the default style with its glyph in softKeyText instead of text", () => {
    const glyph: Component<SoftGlyphProps> = (props) => (
      <path
        d="M0 0 L10 10"
        stroke={props.colour}
        data-testid="test-glyph"
        data-left={props.box.left}
      />
    );
    const root = renderLabel({ kind: "icon", glyph, name: "Test icon", picture: "test" });
    expect(byTestId(root, "soft-label-fill").getAttribute("fill")).toBe(FULL.softKeyFill);
    expect(byTestId(root, "test-glyph").getAttribute("stroke")).toBe(FULL.softKeyText);
    expect(byTestId(root, "test-glyph").getAttribute("data-left")).toBe("464");
    expect(allByTestId(root, "soft-label-text")).toHaveLength(0);
    expect(byTestId(root, "soft-label").getAttribute("data-icon")).toBe("true");
  });

  it("D3-SCR-057 the Monitor labels Freeze and Trends with the third slot blank draw two labels", () => {
    const labels: SoftLabelViews = [
      { kind: "text", style: "default", text: "Freeze" },
      { kind: "text", style: "default", text: "Trends" },
      { kind: "blank" },
    ];
    const root = render(() => (
      <svg>
        <SoftKeyLabels labels={labels} colours={FULL} />
      </svg>
    )).container;
    expect(allByTestId(root, "soft-label-text").map((text) => text.textContent)).toEqual([
      "Freeze",
      "Trends",
    ]);
    expect(byTestId(root, "soft-slot-3").children).toHaveLength(0);
  });

  it("D3-SCR-058 a label changes in the frame its state changes: no pressed look exists, the same view draws the same picture", () => {
    const a = markupOf(renderLabel({ kind: "text", style: "default", text: "Freeze" }));
    cleanup();
    expect(markupOf(renderLabel({ kind: "text", style: "default", text: "Freeze" }))).toBe(a);
    expect(a).not.toContain("pressed");
  });

  it("D3-SCR-087 in high contrast the labels are black with white text in the same shape and a selected label has a black outline", () => {
    const root = renderLabel({ kind: "text", style: "default", text: "Freeze" }, HIGH);
    expect(byTestId(root, "soft-label-fill").getAttribute("fill")).toBe("#000000");
    expect(cornerRadiiOfPath(byTestId(root, "soft-label-fill").getAttribute("d") ?? "")).toEqual({
      top: 5,
      bottom: 0,
    });
    expect(byTestId(root, "soft-label-text").getAttribute("fill")).toBe("#FFFFFF");
    cleanup();
    const selected = renderLabel({ kind: "text", style: "selected", text: "Confirm" }, HIGH);
    expect(byTestId(selected, "soft-label-edge").getAttribute("stroke")).toBe("#000000");
  });
});
