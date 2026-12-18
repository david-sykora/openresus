import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { PatientSnapshotSchema } from "@openresus/protocol";

import { snapshotWire, testSnapshot } from "../../session/fixtures.test-support.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { progressOf } from "../scenario/scenario.test-support.js";
import { DESK_MODE_STORAGE_KEY } from "../shell/desk-mode.js";
import { NO_DESK_DRAFTS, createDeskDrafts } from "./desk-drafts.js";

import type { KeyValueStore } from "../../services/app-services.js";
import type { FakeClient } from "../client/fake-instructor-client.test-support.js";
import type { DeskDrafts } from "./desk-drafts.js";
import type { DiscardReason } from "./draft-model.js";

function memoryStore(initial: Readonly<Record<string, string>> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string): string | null => data.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      data.set(key, value);
    },
  };
}

const VITALS = testSnapshot(1).vitals;

interface Setup {
  readonly fake: FakeClient;
  readonly store: KeyValueStore;
  readonly drafts: DeskDrafts;
  readonly discarded: DiscardReason[];
  readonly dispose: () => void;
}

/** A desk store on a fake client in a running scenario, with the first snapshot, in its own root. */
function setup(initial: Readonly<Record<string, string>> = {}): Setup {
  const fake = createFakeInstructorClient({
    clock: createFakeClock(0),
    startedAtMs: 0,
    snapshot: testSnapshot(1),
    scenarioProgress: progressOf(),
  });
  const store = memoryStore(initial);
  const discarded: DiscardReason[] = [];
  return createRoot((dispose) => ({
    fake,
    store,
    discarded,
    dispose,
    drafts: createDeskDrafts({
      client: fake.client,
      store,
      onDiscarded: (reason) => {
        discarded.push(reason);
      },
    }),
  }));
}

function objectOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return Object.fromEntries(Object.entries(value));
}

function snapshotOf(rhythmId: string, seq: number): ReturnType<typeof testSnapshot> {
  const base = snapshotWire(seq);
  return PatientSnapshotSchema.parse({
    ...base,
    rhythm: { ...objectOf(base["rhythm"]), id: rhythmId },
  });
}

describe("the mode and the drafts of a run screen (MX-53, MX-54)", () => {
  it("MX-53 reads the mode from the store, keeps a choice in it and does not touch the drafts", () => {
    const first = setup({ [DESK_MODE_STORAGE_KEY]: "prepare" });
    expect(first.drafts.mode()).toBe("prepare");
    first.drafts.change({ hr: 120 }, VITALS);
    first.drafts.setMode("now");
    expect(first.store.getItem(DESK_MODE_STORAGE_KEY)).toBe("now");
    expect(first.drafts.mode()).toBe("now");
    expect(first.drafts.count()).toBe(1);
    first.dispose();
    expect(setup().drafts.mode()).toBe("now");
  });

  it("MX-54 collects, replaces and settles drafts", () => {
    const { drafts, dispose } = setup();
    expect(drafts.any()).toBe(false);
    drafts.change({ hr: 120, systolic: 110 }, VITALS);
    drafts.change({ hr: 130 }, VITALS);
    expect(drafts.drafts()).toEqual({ hr: 130, systolic: 110 });
    expect(drafts.count()).toBe(2);
    drafts.settle({ hr: 130 });
    expect(drafts.drafts()).toEqual({ systolic: 110 });
    drafts.discard();
    expect(drafts.any()).toBe(false);
    dispose();
  });

  it("MX-54 without a run screen the desk is Immediate and drafts nothing", () => {
    NO_DESK_DRAFTS.change({ hr: 1 }, VITALS);
    NO_DESK_DRAFTS.setMode("prepare");
    NO_DESK_DRAFTS.discard();
    NO_DESK_DRAFTS.settle({});
    expect(NO_DESK_DRAFTS.mode()).toBe("now");
    expect(NO_DESK_DRAFTS.any()).toBe(false);
    expect(NO_DESK_DRAFTS.count()).toBe(0);
    expect(NO_DESK_DRAFTS.drafts()).toEqual({});
  });
});

describe("the discard of the drafts (MX-57)", () => {
  it("MX-57 a change of the current phase of scenario:progress discards the drafts and says why", () => {
    const { fake, drafts, discarded, dispose } = setup();
    drafts.change({ hr: 120 }, VITALS);
    fake.setScenarioProgress(
      progressOf({
        current: { ...progressOf().current, id: "rosc", title: "ROSC" },
      }),
    );
    expect(drafts.any()).toBe(false);
    expect(discarded).toEqual(["phase"]);
    dispose();
  });

  it("MX-57 a change of the rhythm of the snapshot discards the drafts, whoever sent it", () => {
    const { fake, drafts, discarded, dispose } = setup();
    drafts.change({ hr: 120 }, VITALS);
    fake.setSnapshot(snapshotOf("vf-coarse", 2));
    expect(drafts.any()).toBe(false);
    expect(discarded).toEqual(["rhythm"]);
    dispose();
  });

  it("MX-57 a snapshot with the same rhythm, and a newer one, keep the drafts", () => {
    const { fake, drafts, discarded, dispose } = setup();
    drafts.change({ hr: 120 }, VITALS);
    fake.setSnapshot(snapshotOf("sinus", 2));
    fake.setSnapshot(snapshotOf("sinus", 3));
    expect(drafts.count()).toBe(1);
    expect(discarded).toEqual([]);
    dispose();
  });

  it("MX-57 the run becoming ended discards the drafts and says the run ended", () => {
    const { fake, drafts, discarded, dispose } = setup();
    drafts.change({ hr: 120 }, VITALS);
    fake.endRun(60_000);
    expect(drafts.any()).toBe(false);
    expect(discarded).toEqual(["ended"]);
    dispose();
  });

  it("MX-57 says nothing when there is nothing to discard", () => {
    const { fake, discarded, dispose } = setup();
    fake.setSnapshot(snapshotOf("vf-coarse", 2));
    fake.endRun(60_000);
    expect(discarded).toEqual([]);
    dispose();
  });

  it("MX-57 a lost connection keeps the drafts", () => {
    const { fake, drafts, discarded, dispose } = setup();
    drafts.change({ hr: 120 }, VITALS);
    fake.setLink("reconnecting");
    fake.setLink("joined");
    expect(drafts.count()).toBe(1);
    expect(discarded).toEqual([]);
    dispose();
  });

  it("MX-57 a manual run without a scenario has no phase to change; the rhythm still discards", () => {
    const fake = createFakeInstructorClient({
      clock: createFakeClock(0),
      startedAtMs: 0,
      snapshot: testSnapshot(1),
    });
    const discarded: DiscardReason[] = [];
    const drafts = createRoot(() =>
      createDeskDrafts({
        client: fake.client,
        store: memoryStore(),
        onDiscarded: (reason) => {
          discarded.push(reason);
        },
      }),
    );
    drafts.change({ hr: 120 }, VITALS);
    fake.setScenarioProgress(progressOf());
    expect(drafts.count()).toBe(1);
    fake.setSnapshot(snapshotOf("vf-coarse", 2));
    expect(discarded).toEqual(["rhythm"]);
  });
});
