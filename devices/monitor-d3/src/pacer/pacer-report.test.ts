import { describe, expect, it } from "vitest";

import { reportOf, reportedModeOf } from "./pacer-report.js";
import { runningPacer, stoppedPacer } from "./pacer.test-support.js";

describe("MonitorD3 pacer report", () => {
  it("D3-PAC-054 the report carries on, the set rate and output, the mode word and no pause while 4:1 is not held", () => {
    expect(reportOf(runningPacer(0, { rate: 80, output: 45 }))).toEqual({
      on: true,
      rateBpm: 80,
      currentMa: 45,
      mode: "demand",
      paused: false,
      pauseKind: undefined,
    });
    expect(reportOf(stoppedPacer({ mode: "fixed" })).mode).toBe("nonDemand");
    expect(reportOf(stoppedPacer()).on).toBe(false);
  });

  it("D3-PAC-054 4:1 held reports paused: true with the quarter rate kind, and the rate stays the set rate", () => {
    expect(reportOf({ ...runningPacer(0, { rate: 80 }), held: true })).toMatchObject({
      rateBpm: 80,
      paused: true,
      pauseKind: "quarterRate",
    });
  });

  it("D3-PAC-054 Demand Mode is the word demand and Fixed Mode the word nonDemand", () => {
    expect(reportedModeOf("demand")).toBe("demand");
    expect(reportedModeOf("fixed")).toBe("nonDemand");
  });
});
