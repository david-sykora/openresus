import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { boxOf } from "./layout.js";
import { FULL, HIGH, allByTestId, boxOfRect, byTestId } from "./screen.test-support.js";
import { PacerFocusField, WindowText, Windows, windowEdgeOf } from "./Windows.js";

import type { PaletteColours } from "./palette.js";
import type { WindowView } from "./screen-views.js";
import type { WindowTextLook } from "./Windows.js";

afterEach(cleanup);

function renderWindow(view: WindowView, colours: PaletteColours = FULL): HTMLElement {
  return render(() => (
    <svg>
      <Windows view={view} colours={colours} />
    </svg>
  )).container;
}

/** A sample text of a window look; the real ones come from the models of the windows. */
const SAMPLE_TEXT = "Select Energy: (J)";

const THERAPY_AUX: WindowView = {
  kind: "therapy",
  box: boxOf(0, 163, 799, 328),
  modeLabel: "Manual",
};
const THERAPY_PLAIN: WindowView = {
  kind: "therapy",
  box: boxOf(0, 259, 799, 424),
  modeLabel: "AED",
};
const PACER: WindowView = { kind: "pacer", box: boxOf(0, 307, 799, 424), modeLabel: undefined };

describe("MonitorD3 windows", () => {
  it.each([
    ["with an auxiliary row", THERAPY_AUX, 163, 328],
    ["without an auxiliary row", THERAPY_PLAIN, 259, 424],
  ] as const)(
    "D3-SCR-047 the therapy window %s is x 0..799 y %s..%s filled therapyBg, its bottom 2 px in therapyEdge",
    (_name, view, top, bottom) => {
      const root = renderWindow(view);
      expect(boxOfRect(byTestId(root, "window-fill"))).toEqual({
        left: 0,
        top,
        right: 799,
        bottom,
      });
      expect(byTestId(root, "window-fill").getAttribute("fill")).toBe(FULL.therapyBg);
      const edge = byTestId(root, "window-edge");
      expect(boxOfRect(edge)).toEqual({ left: 0, top: bottom - 1, right: 799, bottom });
      expect(edge.getAttribute("fill")).toBe(FULL.therapyEdge);
      expect(windowEdgeOf(view.box)).toEqual(boxOfRect(edge));
    },
  );

  it("D3-SCR-048 the mode label Manual or AED is centred on x 86 (text-anchor middle) with its cap top at window top + 10 in therapyLabel and the class therapyMode", () => {
    for (const [view, text, y] of [
      [THERAPY_AUX, "Manual", 163 + 10 + 24],
      [THERAPY_PLAIN, "AED", 259 + 10 + 24],
    ] as const) {
      const label = byTestId(renderWindow(view), "window-text-mode");
      expect(label.textContent).toBe(text);
      expect([label.getAttribute("x"), label.getAttribute("y")]).toEqual(["86", String(y)]);
      expect(label.getAttribute("text-anchor")).toBe("middle");
      expect(label.getAttribute("fill")).toBe(FULL.therapyLabel);
      expect(label.getAttribute("data-type")).toBe("therapyMode");
      cleanup();
    }
  });

  it("D3-SCR-049 the pacer window is x 0..799 y 307..424 filled therapyBg with its bottom 2 px in therapyEdge and no mode label", () => {
    const root = renderWindow(PACER);
    expect(boxOfRect(byTestId(root, "window-fill"))).toEqual({
      left: 0,
      top: 307,
      right: 799,
      bottom: 424,
    });
    expect(boxOfRect(byTestId(root, "window-edge"))).toEqual({
      left: 0,
      top: 423,
      right: 799,
      bottom: 424,
    });
    expect(allByTestId(root, "window-text-mode")).toHaveLength(0);
    expect(byTestId(root, "pacer-window")).toBeDefined();
  });

  it("D3-SCR-047 no separator crosses a window: the window draws its fill and edge only", () => {
    expect(renderWindow(THERAPY_AUX).querySelectorAll("line")).toHaveLength(0);
  });

  it("D3-SCR-087 in high contrast the windows are white with black texts and a black bottom edge", () => {
    const root = renderWindow(THERAPY_AUX, HIGH);
    expect(byTestId(root, "window-fill").getAttribute("fill")).toBe("#FFFFFF");
    expect(byTestId(root, "window-edge").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "window-text-mode").getAttribute("fill")).toBe("#000000");
  });
});

describe("MonitorD3 window text looks", () => {
  const LOOKS: readonly (readonly [WindowTextLook, string, keyof PaletteColours])[] = [
    ["mode", "therapyMode", "therapyLabel"],
    ["prompt", "therapyPrompt", "therapyText"],
    ["energy", "energyLarge", "energy"],
    ["countdown", "cprCountdown", "energy"],
    ["info", "therapyInfo", "therapyLabel"],
    ["infoValue", "therapyInfoValue", "therapyText"],
    ["pacerLabel", "windowLabel", "therapyLabel"],
    ["pacerStatus", "windowStatus", "therapyText"],
    ["pacerValue", "pacerValue", "energy"],
  ];

  it.each(LOOKS)(
    "D3-SCR-048 D3-SCR-049 OQ-2415 the look %s is the class %s in the token %s",
    (look, typeClass, token) => {
      const root = render(() => (
        <svg>
          <WindowText look={look} x={300} capTop={200} colours={FULL}>
            {SAMPLE_TEXT}
          </WindowText>
        </svg>
      )).container;
      const text = byTestId(root, `window-text-${look}`);
      expect(text.getAttribute("data-type")).toBe(typeClass);
      expect(text.getAttribute("fill")).toBe(new Map(Object.entries(FULL)).get(token));
      expect(text.getAttribute("x")).toBe("300");
    },
  );

  it("D3-SCR-050 a focused or edited pacer field is a box in pacerFocusFill with a 1 px outline in pacerFocusEdge on its inner edge and its text in pacerFocusText instead of the cursor outline", () => {
    const box = boxOf(520, 330, 659, 400);
    const root = render(() => (
      <svg>
        <PacerFocusField box={box} text="70" colours={FULL} />
      </svg>
    )).container;
    expect(boxOfRect(byTestId(root, "pacer-focus-fill"))).toEqual(box);
    expect(byTestId(root, "pacer-focus-fill").getAttribute("fill")).toBe(FULL.pacerFocusFill);
    const text = byTestId(root, "pacer-focus-text");
    expect(text.textContent).toBe("70");
    expect(text.getAttribute("fill")).toBe(FULL.pacerFocusText);
    expect(text.getAttribute("x")).toBe("590");
    expect(text.getAttribute("y")).toBe(String(330 + 71 / 2 + 28));
    const edge = byTestId(root, "pacer-focus-edge");
    expect(edge.getAttribute("stroke")).toBe(FULL.pacerFocusEdge);
    expect(edge.getAttribute("stroke-width")).toBe("1");
    // The stroke is centred on the line 0.5 px inside the box, so its outer edge is the box edge.
    expect([edge.getAttribute("x"), edge.getAttribute("y")]).toEqual(["520.5", "330.5"]);
    expect([edge.getAttribute("width"), edge.getAttribute("height")]).toEqual(["139", "70"]);
    expect(root.querySelectorAll("[stroke]")).toHaveLength(1);
  });

  it("D3-SCR-050 in high contrast the pacer focus box is black with a white outline and white digits", () => {
    const root = render(() => (
      <svg>
        <PacerFocusField box={boxOf(520, 330, 659, 400)} text="70" colours={HIGH} />
      </svg>
    )).container;
    expect(byTestId(root, "pacer-focus-fill").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "pacer-focus-edge").getAttribute("stroke")).toBe("#FFFFFF");
    expect(byTestId(root, "pacer-focus-text").getAttribute("fill")).toBe("#FFFFFF");
  });
});
