import { describe, expect, it } from "vitest";

import { pressAuto, pressStat } from "./nibp-commands.js";
import { CYCLE_TIMES_MIN } from "./nibp-constants.js";
import { cycleText, nibpLinesText, resultTime, STAT_BAR_TEXT } from "./nibp-format.js";
import { advanceNibp } from "./nibp-step.js";
import { nibpViewOf, NO_NIBP_VIEW } from "./nibp-view.js";
import { freshStep, inputWith, MINUTE } from "./nibp.test-support.js";

describe("MonitorB8 NIBP: texts and the view", () => {
  it("B8-NBP-040 B8-SET-120 the cycle times are 1, 2, 2.5, 3, 4, 5, 10, 15, 20, 30 min and 1, 2, 4 h, in this order", () => {
    expect(CYCLE_TIMES_MIN).toEqual([1, 2, 2.5, 3, 4, 5, 10, 15, 20, 30, 60, 120, 240]);
    expect(CYCLE_TIMES_MIN.map(cycleText)).toEqual([
      "1 min",
      "2 min",
      "2.5 min",
      "3 min",
      "4 min",
      "5 min",
      "10 min",
      "15 min",
      "20 min",
      "30 min",
      "1 h",
      "2 h",
      "4 h",
    ]);
  });

  it("B8-NBP-008 the bar of STAT reads 5 min", () => {
    expect(STAT_BAR_TEXT).toBe("5 min");
  });

  it("B8-NBP-005 the time of a result is the hour without a leading zero and two digits of minutes", () => {
    expect(resultTime("8", "32")).toBe("8:32");
    expect(resultTime("13", "05")).toBe("13:05");
  });

  it("B8-NBP-002 B8-NBP-003 B8-NBP-004 the lines of Sys/Dia (Mean) and (Mean) Sys/Dia, with values and with dashes", () => {
    const shown = { systolic: 126, diastolic: 81, mean: 96 };
    expect(nibpLinesText(shown, true)).toEqual({ primary: "126/ 81", secondary: "(96)" });
    expect(nibpLinesText(shown, false)).toEqual({ primary: "(96)", secondary: "126 / 81" });
    expect(nibpLinesText(undefined, true)).toEqual({ primary: "---/---", secondary: "(---)" });
    expect(nibpLinesText(undefined, false)).toEqual({ primary: "(---)", secondary: "---/---" });
  });

  it("B8-NBP-005 B8-NBP-006 B8-NBP-007 the view: before the first result Manual alone, dashes and no cuff; during a measurement the cuff; with NIBP Auto the bar and no mode text", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    expect(nibpViewOf(freshStep().state, 0)).toEqual(NO_NIBP_VIEW);
    const auto = pressAuto(freshStep(), input, 0);
    const during = nibpViewOf(advanceNibp(auto, input, 3000).state, 3000);
    expect(during.cuffMmHg).toBe(50);
    expect(during.bar).toEqual({ kind: "auto", fill: 3000 / 300_000 });
    const done = advanceNibp(auto, input, 22_000);
    const idle = nibpViewOf(done.state, 22_000);
    expect(idle.cuffMmHg).toBeUndefined();
    expect(idle.shown).toEqual({ systolic: 126, diastolic: 81, mean: 96 });
    expect(idle.mode).toBe("auto");
    expect(idle.resultAtMs).toBe(20_400);
  });

  it("B8-NBP-007 B8-NBP-008 the bar of NIBP Auto fills by the elapsed fraction of the cycle and the bar of STAT by the remaining time of the 5 min", () => {
    const input = inputWith({}, { cycleTimeMin: 5 });
    const auto = advanceNibp(pressAuto(freshStep(), input, 0), input, 30_000);
    expect(nibpViewOf(auto.state, 150_000).bar).toEqual({ kind: "auto", fill: 0.5 });
    expect(nibpViewOf(auto.state, 300_000).bar?.fill).toBe(1);
    const stat = pressStat(auto, input, 100_000);
    expect(nibpViewOf(stat.state, 100_000).bar).toEqual({ kind: "stat", fill: 1 });
    expect(nibpViewOf(stat.state, 100_000 + 2.5 * MINUTE).bar).toEqual({ kind: "stat", fill: 0.5 });
    expect(nibpViewOf(stat.state, 100_000).autoFill).toBeCloseTo(1 / 3, 5);
    expect(nibpViewOf(stat.state, 100_000).stat).toBe(true);
  });
});
