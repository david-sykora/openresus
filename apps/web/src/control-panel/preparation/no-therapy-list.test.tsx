import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogueOf, detailOf, listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { monitor, renderSection } from "./scenario-section.test-support.js";

import type { Rendered } from "../scenario/scenario.test-support.js";

afterEach(() => {
  cleanup();
});

const ITEMS = [
  listItemOf("als-adult", {
    title: "ALS dospělý",
    deviceActions: ["analysisStarted", "defibrillate", "twelveLeadAcquired"],
  }),
  listItemOf("post-rosc-adult", {
    title: "Po ROSC dospělý",
    category: "postRosc",
    deviceActions: ["twelveLeadAcquired"],
  }),
  listItemOf("bradycardia-pacing", {
    title: "Bradykardie",
    category: "rhythm",
    deviceActions: ["pacingChanged", "syncChanged"],
  }),
  listItemOf("sepsis", { title: "Sepse", category: "breathing", deviceActions: [] }),
];

const CATALOGUE = catalogueOf(
  ITEMS,
  ITEMS.map((item) => detailOf(item.id, { title: item.title })),
);

const ALL_WORDS =
  "They need defibrillation, synchronised cardioversion, pacing, or AED rhythm analysis.";

/** The open list of a setup whose training has a connected device for each given model, none by default. */
function list(...models: readonly string[]): Rendered {
  const rendered = renderSection({ catalogue: CATALOGUE, models });
  fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
  return rendered;
}

/** The toggle of the locked group, once the list is there. */
function lockedToggle(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: /^Not possible with the connected/u });
}

/** Opens every folded card, so that all the rows are listed. */
function openAll(): void {
  for (const toggle of screen.getAllByRole("button", { expanded: false })) {
    fireEvent.click(toggle);
  }
}

describe("NT-13 MP-05 SX-64 the list of a training whose connected monitors have no therapy", () => {
  it("NT-13 SX-64 moves the scenarios that need therapy into the locked group headed by the model, and leaves the others in their cards", async () => {
    list("monitor-b8");
    const group = await lockedToggle();
    expect(group.textContent).toContain("Not possible with the connected MonitorB8 · 2");
    // The arrest category has no scenario a MonitorB8 can run, so the first card that has one is
    // open.
    expect(screen.queryByRole("button", { name: /^Cardiac arrest/u })).toBeNull();
    expect(screen.getByRole("button", { name: /^After ROSC/u }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    fireEvent.click(group);
    openAll();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "ALS dospělý",
      "Bradykardie",
    ]);
    expect(screen.getByRole("button", { name: "Po ROSC dospělý Choose" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sepse Choose" })).toBeTruthy();
  });

  it("NT-13 SX-64 says the words in the order shock, sync, pacing, analysis as one disjunction under the heading", async () => {
    list("monitor-b8");
    expect((await lockedToggle()).textContent).toContain(ALL_WORDS);
  });

  it("NT-13 lets a scenario that needs only the 12-lead record be chosen: it is not locked", async () => {
    const rendered = list("monitor-b8");
    await lockedToggle();
    fireEvent.click(screen.getByRole("button", { name: "Po ROSC dospělý Choose" }));
    expect(rendered.fake.commands).toEqual([
      { type: "selectScenario", scenarioId: "post-rosc-adult" },
    ]);
  });

  it.each(["monitor-l15", "monitor-c3"])(
    "NT-13 locks nothing while a %s is connected",
    async (model) => {
      list(model);
      await screen.findByRole("button", { name: /^Cardiac arrest/u });
      expect(
        screen.queryByRole("button", { name: /^Not possible with the connected/u }),
      ).toBeNull();
    },
  );

  it("MP-05 locks nothing while no monitor is connected", async () => {
    list();
    await screen.findByRole("button", { name: /^Cardiac arrest/u });
    expect(screen.queryByRole("button", { name: /^Not possible with the connected/u })).toBeNull();
  });

  it("MP-05 locks nothing when a MonitorB8 and a MonitorL15 are connected: one of them can run it", async () => {
    list("monitor-b8", "monitor-l15");
    await screen.findByRole("button", { name: /^Cardiac arrest/u });
    expect(screen.queryByRole("button", { name: /^Not possible with the connected/u })).toBeNull();
  });

  it("MP-05 locks what two MonitorB8 cannot run, and names the model once", async () => {
    list("monitor-b8", "monitor-b8");
    expect((await lockedToggle()).textContent).toContain("connected MonitorB8 · 2");
  });

  it("MP-05 a disconnected MonitorL15 does not unlock what the connected MonitorB8 cannot run", async () => {
    renderSection({
      catalogue: CATALOGUE,
      client: { devices: [monitor("monitor-b8", 0), monitor("monitor-l15", 1, false)] },
    });
    fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
    expect((await lockedToggle()).textContent).toContain("· 2");
  });
});
