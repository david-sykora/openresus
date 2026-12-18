import { afterEach, describe, expect, it, vi } from "vitest";

import {
  MAX_HELD_CALLS,
  NO_ANALYTICS,
  NO_ANALYTICS_SINK,
  createAnalyticsGate,
} from "./analytics-sink.js";
import { createRecordingSink } from "./recording-sink.test-support.js";

afterEach(() => {
  Reflect.deleteProperty(window, "umami");
});

describe("the analytics gate", () => {
  it("AE-01 does nothing, keeps nothing and shares one function between its methods when analytics is off", () => {
    expect(() => {
      NO_ANALYTICS_SINK.track("training-created", { scenarioId: "als-adult" });
      NO_ANALYTICS_SINK.setContext({ role: "instructor" });
      NO_ANALYTICS_SINK.forward("instructor", { type: "startRun" });
      NO_ANALYTICS_SINK.joinTraining("participant", "session");
      NO_ANALYTICS.open(NO_ANALYTICS_SINK);
      NO_ANALYTICS.close();
    }).not.toThrow();
    const methods = new Set(Object.values(NO_ANALYTICS));
    expect(methods.size).toBe(1);
  });

  it("AE-01 holds the calls of the first moments and hands them to the sink in order when the server says analytics is on", () => {
    const gate = createAnalyticsGate();
    gate.joinTraining("participant", "s1");
    gate.track("device-joined", { deviceId: "monitor-l15" });
    gate.forward("device", { type: "powerChanged", on: true });
    gate.setContext({ role: "participant", trainingRef: "ref" });
    const sink = createRecordingSink();
    gate.open(sink);
    expect(sink.calls.map((call) => call.kind)).toEqual([
      "joinTraining",
      "track",
      "forward",
      "setContext",
    ]);
    gate.track("later");
    expect(sink.eventNames()).toEqual(["device-joined", "device:powerChanged", "later"]);
  });

  it("AE-01 drops the held calls and then does nothing when the server says analytics is off", () => {
    const gate = createAnalyticsGate();
    gate.track("early");
    gate.close();
    gate.track("late");
    const sink = createRecordingSink();
    gate.open(sink);
    gate.track("later still");
    expect(sink.calls).toEqual([]);
  });

  it("AE-01 decides once: a second open or close changes nothing", () => {
    const gate = createAnalyticsGate();
    const first = createRecordingSink();
    const second = createRecordingSink();
    gate.open(first);
    gate.open(second);
    gate.close();
    gate.track("event");
    expect(first.eventNames()).toEqual(["event"]);
    expect(second.calls).toEqual([]);
  });

  it("AE-01 holds at most 100 calls and drops the oldest first", () => {
    const gate = createAnalyticsGate();
    for (let count = 0; count < MAX_HELD_CALLS + 5; count += 1) {
      gate.track(`event-${String(count)}`);
    }
    const sink = createRecordingSink();
    gate.open(sink);
    const names = sink.eventNames();
    expect(names).toHaveLength(MAX_HELD_CALLS);
    expect(names[0]).toBe("event-5");
    expect(names.at(-1)).toBe(`event-${String(MAX_HELD_CALLS + 4)}`);
  });

  it("AE-01 never touches window.umami when analytics is off", () => {
    const read = vi.fn<() => unknown>();
    Object.defineProperty(window, "umami", { configurable: true, get: read });
    const gate = createAnalyticsGate();
    gate.track("early");
    gate.close();
    gate.track("training-created");
    gate.forward("instructor", { type: "startRun" });
    gate.joinTraining("instructor", "session");
    gate.setContext({ role: "instructor" });
    NO_ANALYTICS.track("device-left");
    expect(read).not.toHaveBeenCalled();
  });
});
