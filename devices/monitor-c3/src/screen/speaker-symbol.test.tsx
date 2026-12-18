import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { SPEAKER_SIZE, SpeakerSymbol } from "./symbols/SpeakerSymbol.js";

import type { SpeakerLevel } from "../menus/softkey-label.js";

afterEach(cleanup);

function draw(level: SpeakerLevel): Element {
  const view = render(() => (
    <svg>
      <SpeakerSymbol x={10} y={20} colour="#123456" level={level} />
    </svg>
  ));
  const found = view.container.querySelector("[data-symbol='speaker']");
  if (found === null) {
    throw new Error("No speaker");
  }
  return found;
}

describe("the speaker symbol", () => {
  it("C3-ECG-023 OQ-539 draws the crossed speaker for Off with a cross and no wave", () => {
    const crossed = draw("crossed");
    expect(crossed.getAttribute("data-level")).toBe("crossed");
    expect(crossed.querySelector("[data-symbol='cross']")).not.toBeNull();
    expect(crossed.querySelectorAll("path")).toHaveLength(1);
  });

  it("C3-ECG-023 OQ-539 draws the plain speaker for 4 and one, two and three waves for 6, 8 and 10", () => {
    const paths = (["plain", "oneWave", "twoWaves", "threeWaves"] as const).map(
      (level) => draw(level).querySelectorAll("path").length,
    );
    expect(paths).toEqual([0, 1, 2, 3]);
    expect(draw("plain").querySelector("[data-symbol='cross']")).toBeNull();
  });

  it("C3-ECG-023 OQ-539 draws in the colour of the label inside its box", () => {
    const symbol = draw("threeWaves");
    expect(symbol.getAttribute("stroke")).toBe("#123456");
    expect(symbol.querySelector("polygon")?.getAttribute("fill")).toBe("#123456");
    expect(SPEAKER_SIZE).toEqual({ width: 14, height: 11 });
  });
});
