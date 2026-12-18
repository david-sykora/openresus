import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PatientSnapshotSchema, RhythmSummarySchema } from "@openresus/protocol";
import type { PatientSnapshot, RhythmSummary } from "@openresus/protocol";

import { snapshotWire, testSnapshot } from "../../session/fixtures.test-support.js";
import { progressOf, renderWithClient } from "../scenario/scenario.test-support.js";
import { RunScreen } from "./RunScreen.js";

import type { Rendered } from "../scenario/scenario.test-support.js";

const RHYTHMS: readonly RhythmSummary[] = [
  RhythmSummarySchema.parse({
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  }),
  RhythmSummarySchema.parse({
    id: "vf-coarse",
    labelKey: "physiology.rhythm.vfCoarse",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  }),
];

const CHECKLIST_ID = "scenario:als-adult:v2";

beforeEach(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
});

afterEach(() => {
  cleanup();
});

function objectOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return Object.fromEntries(Object.entries(value));
}

function snapshotOf(rhythmId: string, seq: number): PatientSnapshot {
  const base = snapshotWire(seq);
  return PatientSnapshotSchema.parse({
    ...base,
    rhythm: { ...objectOf(base["rhythm"]), id: rhythmId },
  });
}

async function runScreen(): Promise<Rendered> {
  const rendered = renderWithClient(
    (fake) => <RunScreen client={fake.client} rhythms={RHYTHMS} presets={[]} />,
    {
      locale: "en",
      client: { snapshot: testSnapshot(1), checklistId: CHECKLIST_ID },
    },
  );
  await screen.findByRole("region", { name: "Vital signs" }, { timeout: 10_000 });
  return rendered;
}

async function prepareWithTwoDrafts(): Promise<Rendered> {
  const rendered = await runScreen();
  fireEvent.click(screen.getByRole("radio", { name: "Prepare and send" }));
  fireEvent.click(screen.getByRole("button", { name: "Increase HR" }));
  fireEvent.click(screen.getByRole("button", { name: "Decrease SpO2" }));
  expect(screen.getByText("2 unsent changes")).toBeTruthy();
  return rendered;
}

describe("the drafts on the run screen (MX-57, MX-59, MX-60)", { timeout: 30_000 }, () => {
  it("MX-60 shows no toast while nothing is discarded", async () => {
    await runScreen();
    expect(document.body.textContent).not.toContain("Unsent changes discarded");
    expect(screen.queryByRole("button", { name: "Close message" })).toBeNull();
  });

  it("MX-57 MX-60 a change of the phase discards the drafts and a neutral toast says so", async () => {
    const rendered = await prepareWithTwoDrafts();
    rendered.fake.setScenarioProgress(
      progressOf({ current: { ...progressOf().current, id: "rosc", title: "ROSC" } }),
    );
    const text = await screen.findByText("Unsent changes discarded: the phase changed.");
    const toast = text.closest('[role="status"]');
    expect(toast?.getAttribute("data-tone")).toBe("neutral");
    expect(toast?.querySelector("button")?.getAttribute("aria-label")).toBe("Close message");
    await waitFor(() => {
      expect(screen.queryByRole("group", { name: "Unsent changes" })).toBeNull();
    });
    expect(
      screen.getByRole("radio", { name: "Prepare and send" }).getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("MX-57 a change of the rhythm discards the drafts: 'the rhythm changed'", async () => {
    const rendered = await prepareWithTwoDrafts();
    rendered.fake.setSnapshot(snapshotOf("vf-coarse", 2));
    expect(await screen.findByText("Unsent changes discarded: the rhythm changed.")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Unsent changes" })).toBeNull();
  });

  it("MX-57 the end of the run discards the drafts: 'the run ended'", async () => {
    const rendered = await prepareWithTwoDrafts();
    rendered.fake.endRun(200_000);
    expect(await screen.findByText("Unsent changes discarded: the run ended.")).toBeTruthy();
  });

  it("MX-60 the toast closes with × and after 5 s on the injected clock", async () => {
    const rendered = await prepareWithTwoDrafts();
    rendered.fake.setSnapshot(snapshotOf("vf-coarse", 2));
    await screen.findByText("Unsent changes discarded: the rhythm changed.");
    fireEvent.click(screen.getByRole("button", { name: "Close message" }));
    expect(screen.queryByText("Unsent changes discarded: the rhythm changed.")).toBeNull();
    // A second discard shows a toast again and the clock closes it.
    // The heart rate follows the rhythm in VF, so the second draft is the respiratory rate.
    fireEvent.click(screen.getByRole("button", { name: "Increase RR" }));
    rendered.fake.setSnapshot(snapshotOf("sinus", 3));
    await screen.findByText("Unsent changes discarded: the rhythm changed.");
    rendered.clock.advanceBy(5_000);
    await waitFor(() => {
      expect(screen.queryByText("Unsent changes discarded: the rhythm changed.")).toBeNull();
    });
  });

  it("MX-59 the jump dialog says the drafts will be discarded while drafts exist, and not without them", async () => {
    await runScreen();
    const phases = screen.getByRole("list", { name: "Scenario progress" });
    fireEvent.click(within(phases).getByRole("button", { name: /^3\. /u }));
    const without = await screen.findByRole("dialog");
    expect(
      within(without).queryByText("Unsent changes to the vital signs will be discarded."),
    ).toBeNull();
    fireEvent.click(within(without).getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    fireEvent.click(screen.getByRole("radio", { name: "Prepare and send" }));
    fireEvent.click(screen.getByRole("button", { name: "Increase HR" }));
    fireEvent.click(within(phases).getByRole("button", { name: /^3\. /u }));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Unsent changes to the vital signs will be discarded."),
    ).toBeTruthy();
  });
});
