import { describe, expect, it } from "vitest";

import { otherMode, steppedOutput, steppedRate } from "./pacer-values.js";

describe("MonitorD3 pacer values", () => {
  it("D3-PAC-021 the rate steps by 5 ppm per detent", () => {
    expect(steppedRate(70, 1)).toBe(75);
    expect(steppedRate(70, -1)).toBe(65);
    expect(steppedRate(35, -1)).toBe(30);
  });

  it("D3-PAC-021 a detent beyond a limit leaves the rate at the limit: 30 and 210 ppm, no wrap", () => {
    expect(steppedRate(30, -1)).toBe(30);
    expect(steppedRate(210, 1)).toBe(210);
    expect(steppedRate(205, 1)).toBe(210);
  });

  it("D3-PAC-022 D3-SET-502 OQ-2464 the output steps by 1, 2 or 5 mA per detent, also from a value off the grid", () => {
    expect(steppedOutput(30, 5, 1)).toBe(35);
    expect(steppedOutput(30, 2, 1)).toBe(32);
    expect(steppedOutput(30, 1, -1)).toBe(29);
    expect(steppedOutput(33, 5, 1)).toBe(38);
  });

  it("D3-PAC-022 D3-SET-502 a step that would pass a limit gives the limit: 199 mA + 2 mA is 200 mA, 1 mA - 2 mA is 0 mA", () => {
    expect(steppedOutput(199, 2, 1)).toBe(200);
    expect(steppedOutput(198, 5, 1)).toBe(200);
    expect(steppedOutput(200, 1, 1)).toBe(200);
    expect(steppedOutput(1, 2, -1)).toBe(0);
    expect(steppedOutput(0, 5, -1)).toBe(0);
  });

  it("D3-PAC-023 a detent in either direction shows the other pacer mode", () => {
    expect(otherMode("demand")).toBe("fixed");
    expect(otherMode("fixed")).toBe("demand");
  });
});
