import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";

import { COALESCE_MS } from "./coalescer.js";
import { MAX_EVENT_NAME_LENGTH } from "./event-names.js";
import { trainingRefOf } from "./training-ref.js";
import { createUmamiSink } from "./umami-sink.js";

import type { PropertyValue } from "./property-filter.js";
import type { DigestApi } from "./training-ref.js";
import type { UmamiSink } from "./umami-sink.js";

interface TrackCall {
  readonly name: string;
  readonly data: Readonly<Record<string, PropertyValue>>;
}

/**
 * A digest that answers at once and depends on every byte of its input: 32 bytes, each the sum of the
 * input bytes weighted by their position and the index of the output byte. The real SHA-256 is tested in
 * `training-ref.test.ts`; here it only has to give another reference for another session.
 */
const INSTANT_DIGEST: DigestApi = {
  digest: (_algorithm, data) => {
    const input =
      data instanceof ArrayBuffer
        ? new Uint8Array(data)
        : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const output = Uint8Array.from(
      { length: 32 },
      (_unused, index) =>
        input.reduce((sum, byte, position) => sum + byte * (position + 1) * (index + 1), 0) % 256,
    );
    return Promise.resolve(output.buffer);
  },
};

/** The reference {@link INSTANT_DIGEST} gives a session: the first 16 hexadecimal characters of its digest. */
async function refOf(sessionId: string): Promise<string | undefined> {
  return trainingRefOf(sessionId, INSTANT_DIGEST);
}

/** A window that has no tracker yet; a test adds `umami` when the script has run. */
interface LateTrackerWindow {
  umami?: object;
}

interface Setup {
  readonly sink: UmamiSink;
  readonly calls: TrackCall[];
  readonly clock: FakeClock;
  readonly scope: LateTrackerWindow;
}

function setup(digest: DigestApi | "none" = INSTANT_DIGEST, withTracker = true): Setup {
  const calls: TrackCall[] = [];
  const scope: LateTrackerWindow = withTracker
    ? {
        umami: {
          track(name: string, data: Readonly<Record<string, PropertyValue>>): void {
            calls.push({ name, data });
          },
        },
      }
    : {};
  const clock = createFakeClock(0);
  return {
    sink: createUmamiSink({ clock, scope, digest: digest === "none" ? undefined : digest }),
    calls,
    clock,
    scope,
  };
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

describe("the Umami sink", () => {
  it("AE-02 sends a forwarded command as instructor:<type> with allowed properties only, after the window", () => {
    const { sink, calls, clock } = setup();
    sink.setContext({ role: "instructor" });
    sink.forward("instructor", {
      type: "setRhythm",
      rhythmId: "ventricular-fibrillation",
      rateBpm: 150,
      keepVitals: false,
    });
    expect(calls).toEqual([]);
    clock.advanceBy(COALESCE_MS);
    expect(calls).toEqual([
      {
        name: "instructor:setRhythm",
        data: {
          keepVitals: false,
          rateBpm: 150,
          rhythmId: "ventricular-fibrillation",
          role: "instructor",
        },
      },
    ]);
  });

  it("AE-02 sends a device action as device:<type>", () => {
    const { sink, calls, clock } = setup();
    sink.forward("device", {
      type: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 2,
      at: 61_000,
    });
    clock.advanceBy(COALESCE_MS);
    expect(calls).toEqual([
      { name: "device:defibrillate", data: { energyJ: 200, shockNumber: 2, synchronized: false } },
    ]);
  });

  it("AE-02 sends an entry of the event log as device-event:<type> with the fields of its payload", () => {
    const { sink, calls, clock } = setup();
    sink.forward("device-event", {
      type: "powerChanged",
      seq: 3,
      sessionTimeMs: 61_000,
      source: "device",
      deviceInstanceId: "11111111-2222-3333-4444-555555555555",
      payload: { on: true, at: 61_000 },
    });
    clock.advanceBy(COALESCE_MS);
    expect(calls).toEqual([{ name: "device-event:powerChanged", data: { on: true } }]);
  });

  it("AE-02 sends an entry without a usable payload as an event without properties", () => {
    const { sink, calls, clock } = setup();
    sink.forward("device-event", { type: "sessionStarted", payload: "text" });
    sink.forward("device-event", { type: "sessionEnded" });
    clock.advanceBy(COALESCE_MS);
    expect(calls.map((call) => [call.name, call.data])).toEqual([
      ["device-event:sessionStarted", {}],
      ["device-event:sessionEnded", {}],
    ]);
  });

  it("AE-03 never sends free text, codes, tokens or ids of sessions and device instances", () => {
    const { sink, calls, clock } = setup();
    sink.forward("instructor", {
      type: "setDeviceLabel",
      deviceInstanceId: "11111111-2222-3333-4444-555555555555",
      label: "Bed 4 Mr. Novak",
    });
    sink.track("training-created", {
      sessionId: "abc",
      sessionCode: "K7M2QX",
      instructorToken: "t".repeat(43),
    });
    clock.advanceBy(COALESCE_MS);
    expect(calls.map((call) => call.data)).toEqual([{}, {}]);
  });

  it("AE-06 sends a fader drag as one event with the last properties and the count", () => {
    const { sink, calls, clock } = setup();
    for (let step = 0; step < 6; step += 1) {
      sink.forward("instructor", { type: "setVitals", vitals: { hr: 60 + step }, transitionMs: 0 });
      clock.advanceBy(100);
    }
    clock.advanceBy(COALESCE_MS);
    expect(calls).toEqual([
      {
        name: "instructor:setVitals",
        data: { count: 6, transitionMs: 0, "vitals.hr": 65 },
      },
    ]);
  });

  it("AE-04 sends a lifecycle event at once, after the events that came before it", () => {
    const { sink, calls } = setup();
    sink.forward("device", { type: "powerChanged", on: true, at: 1 });
    sink.track("device-left");
    expect(calls.map((call) => call.name)).toEqual(["device:powerChanged", "device-left"]);
    sink.track("device-joined", { deviceId: "monitor-l15" });
    expect(calls.at(-1)).toEqual({ name: "device-joined", data: { deviceId: "monitor-l15" } });
  });

  it("AE-05 gives every event of one training the same reference and another training another one", async () => {
    const one = setup();
    one.sink.joinTraining("instructor", "session-a");
    one.sink.track("instructor-joined");
    await settle();
    one.sink.joinTraining("participant", "session-a");
    one.sink.track("device-joined", { deviceId: "monitor-c3" });
    await settle();
    const other = setup();
    other.sink.joinTraining("participant", "session-b");
    other.sink.track("device-joined", { deviceId: "monitor-c3" });
    await settle();
    expect(one.calls.map((call) => [call.data["role"], call.data["trainingRef"]])).toEqual([
      ["instructor", await refOf("session-a")],
      ["participant", await refOf("session-a")],
    ]);
    expect(other.calls[0]?.data["trainingRef"]).toBe(await refOf("session-b"));
    expect(await refOf("session-a")).not.toBe(await refOf("session-b"));
  });

  it("AE-05 holds the events made while the reference is computed and sends them with it, in order", async () => {
    const { sink, calls, clock } = setup();
    sink.joinTraining("instructor", "session-a");
    sink.track("instructor-joined");
    sink.forward("instructor", { type: "startRun" });
    expect(calls).toEqual([]);
    await settle();
    clock.advanceBy(COALESCE_MS);
    expect(calls.map((call) => [call.name, call.data["trainingRef"]])).toEqual([
      ["instructor-joined", await refOf("session-a")],
      ["instructor:startRun", await refOf("session-a")],
    ]);
  });

  it("AE-05 computes the reference once for a training joined again", async () => {
    let digests = 0;
    const counting: DigestApi = {
      digest: (algorithm, data) => {
        digests += 1;
        return INSTANT_DIGEST.digest(algorithm, data);
      },
    };
    const { sink } = setup(counting);
    sink.joinTraining("instructor", "session-a");
    await settle();
    sink.joinTraining("instructor", "session-a");
    sink.joinTraining("participant", "session-a");
    await settle();
    expect(digests).toBe(1);
  });

  it("AE-05 leaves the reference out without Web Crypto and still sends the events with the role", async () => {
    const { sink, calls } = setup("none");
    sink.joinTraining("participant", "session-a");
    sink.track("device-joined", { deviceId: "monitor-l15" });
    await settle();
    expect(calls).toEqual([
      { name: "device-joined", data: { deviceId: "monitor-l15", role: "participant" } },
    ]);
  });

  it("AE-05 takes a role and a reference that are set directly", () => {
    const { sink, calls } = setup();
    sink.setContext({ role: "participant", trainingRef: "0123456789abcdef" });
    sink.track("device-left");
    expect(calls[0]?.data).toEqual({ role: "participant", trainingRef: "0123456789abcdef" });
  });

  it("AE-01 holds the events until the tracker script has run, then sends them in order on flush", () => {
    const { sink, calls, scope } = setup(INSTANT_DIGEST, false);
    sink.track("training-created");
    sink.track("instructor-joined");
    scope.umami = {
      track(name: string): void {
        calls.push({ name, data: {} });
      },
    };
    sink.flush();
    expect(calls.map((call) => call.name)).toEqual(["training-created", "instructor-joined"]);
  });

  it("AE-01 flush sends the events that still wait for their window", () => {
    const { sink, calls } = setup();
    sink.forward("instructor", { type: "setVitals", vitals: { hr: 1 }, transitionMs: 0 });
    sink.flush();
    expect(calls.map((call) => call.name)).toEqual(["instructor:setVitals"]);
  });

  it("AE-01 sends no event whose name is empty or longer than 50 characters", () => {
    const { sink, calls } = setup();
    sink.track("");
    sink.track("x".repeat(MAX_EVENT_NAME_LENGTH + 1));
    sink.track("x".repeat(MAX_EVENT_NAME_LENGTH));
    sink.flush();
    expect(calls.map((call) => call.name.length)).toEqual([MAX_EVENT_NAME_LENGTH]);
  });
});
