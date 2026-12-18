import { describe, expect, it } from "vitest";

import { scrollCurrentIntoView } from "./scroll-current.js";

describe("MX-11 the phase strip keeps the current phase in view", () => {
  /** A row 300 px wide with a current button at the given offset and width; jsdom has no layout. */
  function rowWith(left: number, width: number, scrollLeft: number): HTMLElement {
    const row = document.createElement("div");
    const current = document.createElement("button");
    current.setAttribute("aria-current", "step");
    row.append(current);
    Object.defineProperties(row, { clientWidth: { value: 300 } });
    Object.defineProperties(current, {
      offsetLeft: { value: left },
      offsetWidth: { value: width },
    });
    row.scrollLeft = scrollLeft;
    return row;
  }

  it("MX-11 scrolls right until a current button beyond the edge is whole, and left for one before it", () => {
    const right = rowWith(500, 100, 0);
    scrollCurrentIntoView(right);
    expect(right.scrollLeft).toBe(300);
    const left = rowWith(40, 100, 200);
    scrollCurrentIntoView(left);
    expect(left.scrollLeft).toBe(40);
  });

  it("MX-11 leaves the row alone when the current button is whole in view or there is none", () => {
    const inside = rowWith(100, 100, 0);
    scrollCurrentIntoView(inside);
    expect(inside.scrollLeft).toBe(0);
    expect(() => {
      scrollCurrentIntoView(document.createElement("div"));
    }).not.toThrow();
  });
});
