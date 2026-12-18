import { describe, expect, it } from "vitest";

import { nextAlarmEdgeMs } from "./alarm-edges.js";
import { FRESH_ALARM_SIGNALS } from "./alarm-lamp.js";
import { entry, presentationWith } from "./alarm-signals.test-support.js";

describe("MonitorD3 alarm edges: the clock times at which the alarms change the picture", () => {
  const flashing = presentationWith([entry({ activeSinceMs: 1000 })]);

  it("D3-ALM-105 D3-ALM-091 D3-ALM-097 D3-ALM-111 no edge without anything that changes by itself", () => {
    expect(nextAlarmEdgeMs(presentationWith([]), FRESH_ALARM_SIGNALS, 5000)).toBeUndefined();
    expect(
      nextAlarmEdgeMs(presentationWith([entry({ status: "latched" })]), FRESH_ALARM_SIGNALS, 5000),
    ).toBeUndefined();
  });

  it("D3-ALM-105 D3-ALM-111 the edge is the nearest of the numeric flash, the area turn, the pause minute and the lamp phase", () => {
    const memory = { ...FRESH_ALARM_SIGNALS, lamp: { level: "high", sinceMs: 1100 } } as const;
    expect(nextAlarmEdgeMs(flashing, memory, 1000)).toBe(1100);
    expect(nextAlarmEdgeMs(flashing, memory, 1100)).toBe(1350);
    expect(nextAlarmEdgeMs(flashing, { ...memory, lamp: { level: "low", sinceMs: 0 } }, 1100)).toBe(
      1500,
    );
    const paused = presentationWith([], {
      state: "paused",
      pause: { running: true, remainingMs: 100_000 },
    });
    expect(nextAlarmEdgeMs(paused, FRESH_ALARM_SIGNALS, 0)).toBe(40_000);
    const two = presentationWith([entry(), entry({ id: "hrTooLow" })]);
    expect(nextAlarmEdgeMs(two, FRESH_ALARM_SIGNALS, 1999)).toBe(2000);
  });

  it("D3-ALM-105 an edge is always after now: from every instant on a 100 ms grid the loop over the edges moves forward and ends", () => {
    const memory = { ...FRESH_ALARM_SIGNALS, lamp: { level: "medium", sinceMs: 300 } } as const;
    const two = presentationWith([entry({ activeSinceMs: 250 }), entry({ id: "hrTooLow" })]);
    for (let start = 0; start < 5000; start += 100) {
      let now = start;
      for (let step = 0; step < 100; step += 1) {
        const edge = nextAlarmEdgeMs(two, memory, now);
        expect(edge === undefined || edge > now, String(now)).toBe(true);
        now = edge ?? now + 1000;
      }
    }
  });
});
