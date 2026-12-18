import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { BottomRow } from "./BottomRow.js";
import { formatRuntime } from "./date-time.js";
import { FULL, HIGH, byTestId, numberAttribute } from "./screen.test-support.js";

import type { PaletteColours } from "./palette.js";
import type { BottomRowView } from "./screen-views.js";

afterEach(cleanup);

const BLANK_LABELS: BottomRowView["softLabels"] = [
  { kind: "blank" },
  { kind: "blank" },
  { kind: "blank" },
];

function renderBottom(view: Partial<BottomRowView>, colours: PaletteColours = FULL): HTMLElement {
  return render(() => (
    <svg>
      <BottomRow
        view={{ runtime: "00:00", prompt: undefined, softLabels: BLANK_LABELS, ...view }}
        colours={colours}
      />
    </svg>
  )).container;
}

describe("MonitorD3 bottom row", () => {
  it.each([
    ["00:00", 0],
    ["00:42", 42_000],
    ["99:59", 99 * 60_000 + 59_999],
    ["100:00", 100 * 60_000],
    ["100:01", 100 * 60_000 + 1000],
    ["00:59", 59_999],
  ])(
    "D3-SCR-051 the runtime %s is the time since the switch-on, whole seconds cut: %s ms",
    (text, ms) => {
      expect(formatRuntime(ms)).toBe(text);
      const runtime = byTestId(renderBottom({ runtime: formatRuntime(ms) }), "runtime");
      expect(runtime.textContent).toBe(text);
      expect([runtime.getAttribute("x"), runtime.getAttribute("y")]).toEqual(["21", "471"]);
      expect(runtime.getAttribute("fill")).toBe(FULL.text);
      expect(runtime.getAttribute("data-type")).toBe("runtime");
    },
  );

  it("D3-SCR-052 the prompt is one line left at x 158 with its cap top at y 455 in the text token and the class prompt", () => {
    const prompt = byTestId(renderBottom({ prompt: "Not Implemented" }), "prompt");
    expect(prompt.textContent).toBe("Not Implemented");
    expect([prompt.getAttribute("x"), prompt.getAttribute("y")]).toEqual(["158", "467"]);
    expect(prompt.getAttribute("fill")).toBe(FULL.text);
    expect(prompt.getAttribute("data-type")).toBe("prompt");
  });

  it("D3-SCR-052 a long prompt is cut at x 458: the clip covers the prompt area x 115..458", () => {
    const root = renderBottom({
      prompt: "A very long prompt text that is wider than the prompt area of the bottom row",
    });
    const cut = byTestId(root, "prompt-cut");
    expect(numberAttribute(cut, "x")).toBe(115);
    expect(numberAttribute(cut, "x") + numberAttribute(cut, "width") - 1).toBe(458);
    // The cut sits on the group around the scaled text, so that it is not scaled with it (D3-SCR-121).
    expect(byTestId(root, "prompt").parentElement?.getAttribute("clip-path")).toBe(
      "url(#prompt-cut)",
    );
    expect(byTestId(root, "prompt").hasAttribute("clip-path")).toBe(false);
  });

  it("D3-SCR-052 without a prompt nothing is drawn in the prompt area", () => {
    expect(renderBottom({}).querySelectorAll("[data-testid='prompt']")).toHaveLength(0);
  });

  it("D3-SCR-087 the runtime and the prompt are black in high contrast", () => {
    const root = renderBottom({ prompt: "CO2 Zeroing" }, HIGH);
    expect(byTestId(root, "runtime").getAttribute("fill")).toBe("#000000");
    expect(byTestId(root, "prompt").getAttribute("fill")).toBe("#000000");
  });

  it("D3-SCR-051 the runtime keeps running through mode changes and from 100 minutes has three minute digits: 6000 s is 100:00", () => {
    expect(formatRuntime(6_000_000)).toBe("100:00");
    expect(formatRuntime(5_999_999)).toBe("99:59");
  });
});
