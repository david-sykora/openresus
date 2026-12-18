import { describe, expect, it } from "vitest";

import { MAX_CORNER_SPREAD, MIN_BACKGROUND_LIGHTNESS, backgroundKey } from "./key-colour.js";

import type { Rgb } from "./key-colour.js";

const WHITE = { red: 250, green: 251, blue: 252 };
const GREY = { red: 80, green: 82, blue: 84 };

describe("backgroundKey", () => {
  it("four white corners give their average as the key", () => {
    expect(backgroundKey([WHITE, WHITE, { red: 252, green: 251, blue: 250 }, WHITE])).toEqual({
      red: 251,
      green: 251,
      blue: 252,
    });
  });

  it("four dark corners (art that ends at the edge) give no key", () => {
    expect(backgroundKey([GREY, GREY, GREY, GREY])).toBeUndefined();
  });

  it("corners that differ give no key, at the spread of 12 they do", () => {
    expect(MAX_CORNER_SPREAD).toBe(12);
    expect(backgroundKey([WHITE, WHITE, WHITE, { red: 240, green: 250, blue: 250 }])).toBeDefined();
    expect(
      backgroundKey([WHITE, WHITE, WHITE, { red: 239, green: 250, blue: 250 }]),
    ).toBeUndefined();
  });

  it("a background must be light: 215 is, 214 is not", () => {
    expect(MIN_BACKGROUND_LIGHTNESS).toBe(215);
    const grey = (value: number): Rgb => ({ red: value, green: value, blue: value });
    expect(backgroundKey([grey(215), grey(215)])).toEqual(grey(215));
    expect(backgroundKey([grey(214), grey(214)])).toBeUndefined();
  });

  it("no corners give no key", () => {
    expect(backgroundKey([])).toBeUndefined();
  });
});
