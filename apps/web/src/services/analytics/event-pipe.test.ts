import { describe, expect, it } from "vitest";

import { MAX_QUEUED_EVENTS, EventPipe, trackerOf } from "./event-pipe.js";
import { ContextCell } from "./training-context.js";

import type { CoalescedEvent } from "./coalescer.js";
import type { PropertyValue } from "./property-filter.js";

interface TrackCall {
  readonly name: string;
  readonly data: Readonly<Record<string, PropertyValue>>;
}

const SETTLED = new ContextCell("participant", "0123456789abcdef", true);

function event(name: string, cell: ContextCell = SETTLED, count = 1): CoalescedEvent {
  return { name, properties: { on: true }, cell, count };
}

/** A window whose tracker script has run, with the calls it received. */
interface TrackerWindow {
  readonly scope: object;
  readonly calls: TrackCall[];
}

/** A window that has no tracker yet; a test adds `umami` when the script has run. */
interface LateTrackerWindow {
  umami?: object;
}

function windowWithTracker(): TrackerWindow {
  const calls: TrackCall[] = [];
  const scope = {
    umami: {
      track(name: string, data: Readonly<Record<string, PropertyValue>>): void {
        calls.push({ name, data });
      },
    },
  };
  return { scope, calls };
}

describe("the event pipe", () => {
  it("AE-01 sends an event to window.umami.track with its properties, the role and the training reference", () => {
    const { scope, calls } = windowWithTracker();
    new EventPipe(scope).push(event("device:powerChanged"));
    expect(calls).toEqual([
      {
        name: "device:powerChanged",
        data: { on: true, role: "participant", trainingRef: "0123456789abcdef" },
      },
    ]);
  });

  it("AE-01 adds the count only for a group of more than one event", () => {
    const { scope, calls } = windowWithTracker();
    const pipe = new EventPipe(scope);
    pipe.push(event("a", SETTLED, 1));
    pipe.push(event("b", SETTLED, 7));
    expect(calls.map((call) => call.data["count"])).toEqual([undefined, 7]);
  });

  it("AE-01 leaves out the role and the reference that are not known", () => {
    const { scope, calls } = windowWithTracker();
    new EventPipe(scope).push(event("a", new ContextCell(undefined, undefined, true)));
    expect(calls[0]?.data).toEqual({ on: true });
  });

  it("AE-01 holds events while the tracker script has not run and sends them in order when it has", () => {
    const scope: LateTrackerWindow = {};
    const pipe = new EventPipe(scope);
    pipe.push(event("first"));
    pipe.push(event("second"));
    expect(pipe.waiting).toBe(2);
    const calls: string[] = [];
    scope.umami = {
      track(name: string): void {
        calls.push(name);
      },
    };
    pipe.drain();
    expect(calls).toEqual(["first", "second"]);
    expect(pipe.waiting).toBe(0);
  });

  it("AE-01 holds at most 100 events and drops the oldest first", () => {
    const scope: LateTrackerWindow = {};
    const pipe = new EventPipe(scope);
    for (let index = 0; index < MAX_QUEUED_EVENTS + 3; index += 1) {
      pipe.push(event(`event-${String(index)}`));
    }
    expect(pipe.waiting).toBe(MAX_QUEUED_EVENTS);
    const names: string[] = [];
    scope.umami = {
      track(name: string): void {
        names.push(name);
      },
    };
    pipe.drain();
    expect(names[0]).toBe("event-3");
    expect(names).toHaveLength(MAX_QUEUED_EVENTS);
  });

  it("AE-01 holds an event whose training reference is still being computed, and the ones after it", () => {
    const { scope, calls } = windowWithTracker();
    const pending = new ContextCell("participant", undefined, false);
    const pipe = new EventPipe(scope);
    pipe.push(event("a", pending));
    pipe.push(event("b"));
    expect(calls).toEqual([]);
    pending.settle("feedfacefeedface");
    pipe.drain();
    expect(calls.map((call) => [call.name, call.data["trainingRef"]])).toEqual([
      ["a", "feedfacefeedface"],
      ["b", "0123456789abcdef"],
    ]);
  });

  it("AE-01 swallows a tracker that throws and goes on with the next event", () => {
    const names: string[] = [];
    const scope = {
      umami: {
        track(name: string): void {
          if (name === "bad") {
            throw new Error("the tracker failed");
          }
          names.push(name);
        },
      },
    };
    const pipe = new EventPipe(scope);
    expect(() => {
      pipe.push(event("bad"));
      pipe.push(event("good"));
    }).not.toThrow();
    expect(names).toEqual(["good"]);
  });

  it.each([
    ["no umami", {}],
    ["umami is not an object", { umami: 3 }],
    ["umami is null", { umami: null }],
    ["track is not a function", { umami: { track: "x" } }],
  ])("AE-01 finds no tracker when %s", (_label, scope) => {
    expect(trackerOf(scope)).toBeUndefined();
  });

  it("AE-01 calls track with the tracker as the receiver", () => {
    let receiverIsTracker = false;
    const umami = {
      track(this: unknown): void {
        receiverIsTracker = this === umami;
      },
    };
    trackerOf({ umami })?.("a", {});
    expect(receiverIsTracker).toBe(true);
  });
});
