import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { createFakeInstructorClient } from "../../client/fake-instructor-client.test-support.js";
import { snapshotWith } from "../../patient/desk.test-support.js";
import { FIRST_CABLE, createLastCable } from "./last-cable.js";

import type { FakeClient } from "../../client/fake-instructor-client.test-support.js";

/** A fake client whose snapshot has this cable. */
function clientWith(set: "none" | "limb3" | "limb5" | "twelveLead"): FakeClient {
  return createFakeInstructorClient({
    clock: createFakeClock(0),
    startedAtMs: 0,
    snapshot: snapshotWith({ attachments: { ecgLeads: { set, off: [] } } }),
  });
}

describe("the last cable of the ECG (MX-63)", () => {
  it("MX-63 is the first cable of a tab that saw none: three leads", () => {
    expect(FIRST_CABLE).toBe("limb3");
    createRoot((dispose) => {
      const memory = createLastCable(clientWith("none").client);
      expect(memory.cable()).toBeUndefined();
      dispose();
    });
  });

  it("MX-63 remembers the cable of the first snapshot and follows later cables", () => {
    createRoot((dispose) => {
      const fake = clientWith("limb5");
      const memory = createLastCable(fake.client);
      expect(memory.cable()).toBe("limb5");
      fake.setSnapshot(
        snapshotWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } }, seq: 2 }),
      );
      expect(memory.cable()).toBe("twelveLead");
      dispose();
    });
  });

  it("MX-63 keeps the last cable when the cable goes to 'None' and when the snapshot is gone", () => {
    createRoot((dispose) => {
      const fake = clientWith("limb3");
      const memory = createLastCable(fake.client);
      fake.setSnapshot(
        snapshotWith({ attachments: { ecgLeads: { set: "none", off: [] } }, seq: 2 }),
      );
      expect(memory.cable()).toBe("limb3");
      fake.setSnapshot(undefined);
      expect(memory.cable()).toBe("limb3");
      dispose();
    });
  });
});
