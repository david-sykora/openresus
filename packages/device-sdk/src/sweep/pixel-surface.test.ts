import { describe, expect, it } from "vitest";

import { PixelSurface } from "./pixel-surface.test-support.js";

describe("software canvas", () => {
  it("keeps the colour of every pixel, the last one drawn on top, and counts set pixels", () => {
    const surface = new PixelSurface(6, 2);
    surface.strokeStyle = "#00ff00";
    surface.lineWidth = 2;
    surface.beginPath();
    surface.moveTo(0, 1);
    surface.lineTo(6, 1);
    surface.stroke();
    surface.fillStyle = "#ffffff";
    surface.beginPath();
    surface.moveTo(2, 0);
    surface.lineTo(4, 0);
    surface.lineTo(4, 2);
    surface.lineTo(2, 2);
    surface.closePath();
    surface.fill();
    expect(surface.colourRows()).toEqual(["112211", "112211"]);
    expect(surface.rows()).toEqual(["######", "######"]);
    expect(surface.count()).toBe(12);
  });

  it("numbers the colours by name, so the drawing order does not matter", () => {
    const first = new PixelSurface(4, 1);
    const second = new PixelSurface(4, 1);
    for (const [surface, colours] of [
      [first, ["#ffffff", "#00ff00"]],
      [second, ["#00ff00", "#ffffff"]],
    ] as const) {
      const [left, right] = colours;
      surface.fillStyle = left;
      surface.beginPath();
      surface.moveTo(0, 0);
      surface.lineTo(2, 0);
      surface.lineTo(2, 1);
      surface.lineTo(0, 1);
      surface.closePath();
      surface.fill();
      surface.fillStyle = right;
      surface.beginPath();
      surface.moveTo(2, 0);
      surface.lineTo(4, 0);
      surface.lineTo(4, 1);
      surface.lineTo(2, 1);
      surface.closePath();
      surface.fill();
    }
    expect(first.colourRows()).toEqual(["2211"]);
    expect(second.colourRows()).toEqual(["1122"]);
  });

  it("counts a pixel on the edge of a polygon as outside it", () => {
    const surface = new PixelSurface(4, 4);
    surface.beginPath();
    surface.moveTo(0, 0);
    surface.lineTo(2.5, 0);
    surface.lineTo(2.5, 4);
    surface.lineTo(0, 4);
    surface.closePath();
    surface.fill();
    expect(surface.rows()[0]).toBe("##..");
  });

  it("fills nothing without a path", () => {
    const surface = new PixelSurface(2, 2);
    surface.fill();
    surface.closePath();
    expect(surface.count()).toBe(0);
  });
});
