import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { ScreenText } from "./ScreenText.js";
import { textWidthPx } from "./text-metrics.js";

import type { TextAnchor } from "./ScreenText.js";
import type { TypeClass } from "./typography.js";

afterEach(cleanup);

/** One text drawn inside an SVG, returned as the SVG `text` element. */
function drawn(typeClass: TypeClass, anchor: TextAnchor | undefined, text: string): Element {
  const view = render(() => (
    <svg>
      <ScreenText
        typeClass={typeClass}
        x={300}
        y={50}
        fill="#FFFFFF"
        {...(anchor === undefined ? {} : { anchor })}
      >
        {text}
      </ScreenText>
    </svg>
  ));
  const element = view.container.querySelector("text");
  if (element === null) {
    throw new Error("No text was drawn");
  }
  return element;
}

describe("MonitorB8 screen text with letter spacing", () => {
  it.each([
    ["end", 1],
    ["middle", 0.5],
  ] as const)(
    "B8-SCR-096 B8-SCR-103 B8-SCR-107 a text of a tracked class with the anchor %s is drawn from its left edge computed from the width",
    (anchor, share) => {
      for (const [typeClass, text] of [
        ["valueXL", "80"],
        ["key", "Procedures"],
        ["menuTitle", "Monitor Setup"],
      ] as const) {
        const element = drawn(typeClass, anchor, text);
        expect(element.getAttribute("text-anchor"), typeClass).toBe("start");
        expect(Number(element.getAttribute("x")), typeClass).toBeCloseTo(
          300 - share * textWidthPx(text, typeClass),
          6,
        );
        cleanup();
      }
    },
  );

  it("B8-SCR-096 a text of a tracked class with the anchor start keeps its x", () => {
    const element = drawn("valueXL", "start", "80");
    expect(element.getAttribute("text-anchor")).toBe("start");
    expect(element.getAttribute("x")).toBe("300");
  });

  it("B8-SCR-096 B8-SCR-107 an untracked class keeps its anchor and its x, and a text without an anchor starts at its x", () => {
    const end = drawn("winLabel", "end", "150");
    expect(end.getAttribute("text-anchor")).toBe("end");
    expect(end.getAttribute("x")).toBe("300");
    cleanup();
    const middle = drawn("time", "middle", "13:49");
    expect(middle.getAttribute("text-anchor")).toBe("middle");
    expect(middle.getAttribute("x")).toBe("300");
    cleanup();
    const plain = drawn("tab", undefined, "Setup");
    expect(plain.getAttribute("text-anchor")).toBe("start");
  });

  it("B8-SCR-114 a text carries the face of its class: Condensed Bold for values and texts, Condensed Medium for messages", () => {
    expect(drawn("valueXL", "start", "80").getAttribute("data-face")).toBe("text");
    cleanup();
    expect(drawn("message", "start", "Case").getAttribute("data-face")).toBe("message");
  });
});
