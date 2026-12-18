import { describe, expect, it } from "vitest";

import { TEXT_STYLES, anchoredX, spacingPx, textStyleOf } from "./typography.js";

describe("typography", () => {
  it("L15-SCR-101 gives every text class a size and a height", () => {
    for (const style of Object.values(TEXT_STYLES)) {
      expect(style.sizePx).toBeGreaterThan(style.heightPx);
    }
  });

  it("L15-SCR-102 works the letter spacing out in px from the size", () => {
    expect(spacingPx({ face: "bold", sizePx: 50, spacingEm: 0.04, heightPx: 36 })).toBe(2);
  });

  it("L15-SCR-102 compensates the trailing spacing for centred and right aligned text", () => {
    const style = { face: "bold", sizePx: 50, spacingEm: 0.04, heightPx: 36 } as const;
    expect(anchoredX(style, "start", 100)).toBe(100);
    expect(anchoredX(style, "middle", 100)).toBe(101);
    expect(anchoredX(style, "end", 100)).toBe(102);
  });

  it("L15-SCR-103 finds a text class by its ID", () => {
    expect(textStyleOf("hrValue")).toBe(TEXT_STYLES.hrValue);
  });
});
