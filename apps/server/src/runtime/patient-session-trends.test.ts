import { describe, expect, it } from "vitest";

import {
  createRuntimeFixture,
  deviceAction,
  FIXTURE_SENDER,
  setVitals,
  tickFor,
} from "./fixtures.test-support.js";
import { TICK_INTERVAL_MS } from "./patient-session-runtime.js";

describe("PatientSessionRuntime trends", () => {
  it("has no trends while every vital holds", () => {
    const fixture = createRuntimeFixture();
    tickFor(fixture, 5000);
    expect(fixture.runtime.trends()).toEqual([]);
    expect(fixture.trendEvents).toEqual([]);
  });

  it("lists a moving vital at once, before the tick, and tells the listeners with the next tick", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 42_000));
    expect(fixture.runtime.trends()).toEqual([{ vital: "hr", to: 0, endsAtMs: 42_000 }]);
    expect(fixture.trendEvents).toEqual([]);
    tickFor(fixture, TICK_INTERVAL_MS);
    expect(fixture.trendEvents).toEqual([[{ vital: "hr", to: 0, endsAtMs: 42_000 }]]);
  });

  it("tells the listeners once per change, not at every tick", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 42_000));
    tickFor(fixture, 20_000);
    expect(fixture.trendEvents).toHaveLength(1);
  });

  it("tells the listeners again when a target changes", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 42_000));
    tickFor(fixture, 1000);
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 150 }, 42_000));
    tickFor(fixture, 1000);
    expect(fixture.trendEvents.map((trends) => trends.map((trend) => trend.to))).toEqual([
      [0],
      [150],
    ]);
  });

  it("tells the listeners when another vital starts to move and when one ends", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 10_000));
    tickFor(fixture, 1000);
    fixture.runtime.handleInstructorCommand(setVitals({ spo2: 60 }, 3_000));
    tickFor(fixture, 1000);
    tickFor(fixture, 3000);
    const names = fixture.trendEvents.map((trends) => trends.map((trend) => trend.vital));
    expect(names).toEqual([["hr"], ["hr", "spo2"], ["hr"]]);
  });

  it("tells the listeners an empty list when the last trend ends, at the tick that finds it ended", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 1000));
    tickFor(fixture, 1000);
    expect(fixture.trendEvents).toHaveLength(2);
    expect(fixture.trendEvents.at(-1)).toEqual([]);
  });

  it("does not tell the listeners about a change that happens at once", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 30 }, 0));
    tickFor(fixture, 2000);
    expect(fixture.trendEvents).toEqual([]);
  });

  it("gives the end of the transition as a session time", () => {
    const fixture = createRuntimeFixture();
    tickFor(fixture, 2000);
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 42_000));
    expect(fixture.runtime.trends()).toEqual([{ vital: "hr", to: 0, endsAtMs: 44_000 }]);
  });

  it("stops telling a listener that unsubscribed", () => {
    const fixture = createRuntimeFixture();
    const received: number[] = [];
    const stop = fixture.runtime.subscribeTrends((trends) => received.push(trends.length));
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 60_000));
    tickFor(fixture, TICK_INTERVAL_MS);
    stop();
    fixture.runtime.handleInstructorCommand(setVitals({ spo2: 70 }, 60_000));
    tickFor(fixture, TICK_INTERVAL_MS);
    expect(received).toEqual([1]);
    expect(fixture.trendEvents).toHaveLength(2);
  });

  it("does not tell the listeners after dispose", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleInstructorCommand(setVitals({ hr: 0 }, 60_000));
    fixture.runtime.dispose();
    tickFor(fixture, 1000);
    expect(fixture.trendEvents).toEqual([]);
  });

  it("is not changed by a device action that does not move a vital", () => {
    const fixture = createRuntimeFixture();
    fixture.runtime.handleDeviceAction(
      FIXTURE_SENDER,
      deviceAction({ type: "powerChanged", on: true, at: 1 }),
    );
    tickFor(fixture, 1000);
    expect(fixture.trendEvents).toEqual([]);
  });
});
