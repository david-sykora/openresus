import { cleanup, fireEvent, screen, waitFor } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import type { ScenarioId, SessionScenario } from "@openresus/protocol";

import { catalogueOf, detailOf, listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { SUMMARY } from "../scenario/scenario.test-support.js";
import { monitor, renderSection } from "./scenario-section.test-support.js";

import type { Rendered } from "../scenario/scenario.test-support.js";
import type { SectionOptions } from "./scenario-section.test-support.js";

afterEach(() => {
  cleanup();
});

const ITEMS = [
  listItemOf("als-adult", {
    title: "ALS dospělý",
    summary: "Muž (62) se zhroutil při námaze.",
    deviceActions: ["analysisStarted", "defibrillate", "twelveLeadAcquired"],
  }),
  listItemOf("post-rosc-adult", {
    title: "Péče po ROSC",
    summary: "Péče po obnovení oběhu.",
    category: "postRosc",
    deviceActions: ["twelveLeadAcquired"],
  }),
  listItemOf("sepsis", { title: "Sepse", summary: "Septický šok.", category: "breathing" }),
];

const CATALOGUE = catalogueOf(
  ITEMS,
  ITEMS.map((item) => detailOf(item.id, { title: item.title })),
);

/** A scenario of `session:state.scenario`, as the server reports a choice. */
function scenarioOf(id: ScenarioId, mode: "auto" | "ask" = "auto"): SessionScenario {
  return { ...SUMMARY, scenarioId: id, mode };
}

const POST_ROSC = scenarioOf(ITEMS[1]?.id ?? SUMMARY.scenarioId);

function section(options: Partial<SectionOptions> = {}): Rendered {
  return renderSection({ catalogue: CATALOGUE, ...options });
}

/** The row button of a scenario, by its title and its word. */
function row(title: string, word = "Choose"): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>("button", { name: `${title} ${word}` });
}

/** Waits until the list has loaded: the card of the first category is there. */
async function listed(): Promise<void> {
  await screen.findByRole("button", { name: /Cardiac arrest/u });
}

/** Opens the card of the category After ROSC, where the chosen scenario of these tests stands. */
function openPostRosc(): void {
  fireEvent.click(screen.getByRole("button", { name: /After ROSC/u }));
}

function radio(name: string): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>("radio", { name });
}

describe("SX-61 the mode choice", () => {
  it("SX-61 offers Manual mode and Scenario in one radio group under the heading, Manual mode checked, with its description", () => {
    section();
    expect(screen.getByRole("heading", { level: 2, name: "Scenario" })).toBeTruthy();
    const group = screen.getByRole("radiogroup", { name: "Scenario" });
    expect(group.querySelectorAll("[role='radio']")).toHaveLength(2);
    expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("false");
    expect(
      screen.getByText(
        "You set the rhythm and the vital signs yourself, with no tasks and no assessment.",
      ),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Search scenarios")).toBeNull();
  });

  it("SX-61 shows the list and sends nothing when Scenario is chosen with nothing picked", async () => {
    const { fake } = section();
    fireEvent.click(radio("Scenario"));
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
    expect(await screen.findByLabelText("Search scenarios")).toBeTruthy();
    expect(fake.commands).toEqual([]);
    expect(
      screen.queryByText("You set the rhythm and the vital signs yourself", { exact: false }),
    ).toBeNull();
  });

  it("SX-61 sends nothing and hides the list when Manual mode is chosen again with nothing picked", async () => {
    const { fake } = section();
    fireEvent.click(radio("Scenario"));
    await listed();
    fireEvent.click(radio("Manual mode"));
    expect(fake.commands).toEqual([]);
    expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByLabelText("Search scenarios")).toBeNull();
  });

  it("SX-61 sends selectScenario null for Manual mode while a scenario is chosen and shows it once the state follows", async () => {
    const { fake } = section({ client: { scenario: SUMMARY } });
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(radio("Manual mode"));
    await waitFor(() => {
      expect(fake.commands).toEqual([{ type: "selectScenario", scenarioId: null }]);
    });
    fake.setScenario(null);
    await waitFor(() => {
      expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    });
    expect(screen.queryByRole("region", { name: "Chosen scenario" })).toBeNull();
  });

  it("SX-61 says why the server refused Manual mode under the mode choice and keeps the scenario", async () => {
    const { fake } = section({ client: { scenario: SUMMARY } });
    fake.outcome = { ok: false, error: "conflict", message: "runStarted" };
    fireEvent.click(radio("Manual mode"));
    expect((await screen.findByRole("alert")).textContent).not.toBe("");
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("region", { name: "Chosen scenario" })).toBeTruthy();
  });

  it("SX-61 follows session:state: a choice from another panel checks Scenario, and a dropped one shows Manual mode again", async () => {
    const { fake } = section();
    fake.setScenario(SUMMARY);
    expect(await screen.findByRole("region", { name: "Chosen scenario" })).toBeTruthy();
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
    fake.setScenario(null);
    await waitFor(() => {
      expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    });
  });

  it("SX-61 keeps Scenario with nothing picked on this panel only: a second panel shows Manual mode", async () => {
    section();
    fireEvent.click(radio("Scenario"));
    await listed();
    cleanup();
    section();
    expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
  });

  it("SX-61 keeps Scenario with nothing picked and its list when session:state changes without a scenario, as when a monitor joins", async () => {
    const { fake } = section();
    fireEvent.click(radio("Scenario"));
    await listed();
    fake.setDevices([monitor("monitor-l15", 0)]);
    await screen.findByRole("button", { name: /Cardiac arrest/u });
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByLabelText("Search scenarios")).toBeTruthy();
  });

  it("SX-61 shows Manual mode when session:state.scenario becomes null while Scenario was chosen with nothing picked", async () => {
    const { fake } = section({ client: { scenario: SUMMARY } });
    fireEvent.click(radio("Manual mode"));
    await waitFor(() => {
      expect(fake.commands).toHaveLength(1);
    });
    fake.setScenario(null);
    await waitFor(() => {
      expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    });
    fireEvent.click(radio("Scenario"));
    await listed();
    fake.setScenario(POST_ROSC);
    await screen.findByRole("region", { name: "Chosen scenario" });
    fake.setScenario(null);
    await waitFor(() => {
      expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    });
    expect(screen.queryByLabelText("Search scenarios")).toBeNull();
  });

  it("SX-73 disables the mode options with the banner as their description while the panel reconnects", async () => {
    const { fake } = section();
    fake.setLink("reconnecting");
    await waitFor(() => {
      expect(radio("Scenario").disabled).toBe(true);
    });
    expect(radio("Manual mode").disabled).toBe(true);
  });

  it("SX-72 shows the mode and disables both options after the run started", async () => {
    const { fake } = section({ client: { scenario: SUMMARY } });
    fake.startRun(1000);
    await waitFor(() => {
      expect(radio("Scenario").disabled).toBe(true);
    });
    expect(radio("Manual mode").disabled).toBe(true);
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
  });

  it("SX-72 shows Manual mode and no list after the run started with nothing chosen, also while Scenario was checked", async () => {
    const { fake } = section();
    fireEvent.click(radio("Scenario"));
    await listed();
    fake.startRun(1000);
    await waitFor(() => {
      expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
    });
    expect(screen.queryByLabelText("Search scenarios")).toBeNull();
  });
});

describe("SX-63 one tap chooses", () => {
  it("SX-63 sends selectScenario at once for a tap, greys the other rows and both options while it is in flight, and shows the card that takes the focus", async () => {
    const { fake } = section();
    fireEvent.click(radio("Scenario"));
    await listed();
    const tapped = row("ALS dospělý");
    fireEvent.click(tapped);
    expect(tapped.getAttribute("aria-busy")).toBe("true");
    expect(tapped.disabled).toBe(true);
    expect(tapped.querySelector("svg[data-icon='spinner-arc']")).not.toBeNull();
    expect(radio("Manual mode").disabled).toBe(true);
    expect(radio("Scenario").disabled).toBe(true);
    await waitFor(() => {
      expect(fake.commands).toEqual([{ type: "selectScenario", scenarioId: "als-adult" }]);
    });
    fake.setScenario(SUMMARY);
    const card = await screen.findByRole("region", { name: "Chosen scenario" });
    await waitFor(() => {
      expect(document.activeElement).toBe(card);
    });
    expect(screen.queryByLabelText("Search scenarios")).toBeNull();
  });

  it("SX-63 takes the focus once: a card for a choice from another panel after a local pick leaves the focus where it was", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await listed();
    fireEvent.click(screen.getByRole("button", { name: /Breathlessness and shock/u }));
    fireEvent.click(row("Sepse"));
    await waitFor(() => {
      expect(fake.commands).toHaveLength(1);
    });
    fake.setScenario(scenarioOf(ITEMS[2]?.id ?? SUMMARY.scenarioId));
    const card = await screen.findByRole("region", { name: "Chosen scenario" });
    await waitFor(() => {
      expect(document.activeElement).toBe(card);
    });
    const outside = document.createElement("button");
    document.body.append(outside);
    outside.focus();
    fake.setScenario(scenarioOf(ITEMS[0]?.id ?? SUMMARY.scenarioId));
    const next = await screen.findByRole("region", { name: "Chosen scenario" });
    await waitFor(() => {
      expect(next.textContent).toContain("ALS dospělý");
    });
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("SX-63 greys the other rows while a tap is in flight and sends nothing for a second tap", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await listed();
    openPostRosc();
    const first = row("ALS dospělý");
    const chosen = screen.getByRole<HTMLButtonElement>("button", { name: "Péče po ROSC Chosen" });
    fireEvent.click(first);
    expect(chosen.disabled).toBe(true);
    fireEvent.click(first);
    fireEvent.click(chosen);
    await waitFor(() => {
      expect(fake.commands).toHaveLength(1);
    });
  });

  it("SX-63 says in words why the server refused, in an alert under the search field, and the list stays", async () => {
    const { fake } = section();
    fake.outcome = { ok: false, error: "conflict", message: "unsupportedMonitor" };
    fireEvent.click(radio("Scenario"));
    await listed();
    fireEvent.click(row("ALS dospělý"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(
      "The monitor model of this training cannot run this scenario.",
    );
    expect(screen.getByLabelText("Search scenarios").compareDocumentPosition(alert)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(row("ALS dospělý").disabled).toBe(false);
    expect(radio("Scenario").disabled).toBe(false);
  });

  it("SX-63 a tap that is accepted is not an alert, and the next tap clears an earlier refusal", async () => {
    const { fake } = section();
    fake.outcome = { ok: false, error: "conflict", message: "unsupportedMonitor" };
    fireEvent.click(radio("Scenario"));
    await listed();
    fireEvent.click(row("ALS dospělý"));
    await screen.findByRole("alert");
    fake.outcome = { ok: true };
    fireEvent.click(row("ALS dospělý"));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("SX-73 greys the rows while the panel reconnects, but not Change, the search or the folds", async () => {
    const { fake } = section();
    fireEvent.click(radio("Scenario"));
    await listed();
    fake.setLink("reconnecting");
    await waitFor(() => {
      expect(row("ALS dospělý").disabled).toBe(true);
    });
    expect(screen.getByLabelText<HTMLInputElement>("Search scenarios").disabled).toBe(false);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: /Cardiac arrest/u }).disabled,
    ).toBe(false);
  });
});

describe("SX-66 Change", () => {
  it("SX-66 shows the list without sending anything, moves the focus to the search and marks the chosen row", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    const search = await screen.findByLabelText("Search scenarios");
    await waitFor(() => {
      expect(document.activeElement).toBe(search);
    });
    await listed();
    expect(fake.commands).toEqual([]);
    expect(radio("Scenario").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("region", { name: "Chosen scenario" })).toBeNull();
    openPostRosc();
    expect(screen.getByRole("button", { name: "Péče po ROSC Chosen" })).toBeTruthy();
  });

  it("SX-66 returns to the card without a command when the chosen row is tapped, and the card takes the focus", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await listed();
    openPostRosc();
    fireEvent.click(screen.getByRole("button", { name: "Péče po ROSC Chosen" }));
    const card = await screen.findByRole("region", { name: "Chosen scenario" });
    expect(fake.commands).toEqual([]);
    await waitFor(() => {
      expect(document.activeElement).toBe(card);
    });
  });

  it("SX-66 chooses another scenario with a tap on its row and shows the card of the new scenario", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await listed();
    fireEvent.click(screen.getByRole("button", { name: /Breathlessness and shock/u }));
    fireEvent.click(row("Sepse"));
    await waitFor(() => {
      expect(fake.commands).toEqual([{ type: "selectScenario", scenarioId: "sepsis" }]);
    });
    fake.setScenario(scenarioOf(ITEMS[2]?.id ?? SUMMARY.scenarioId));
    const card = await screen.findByRole("region", { name: "Chosen scenario" });
    expect(card.textContent).toContain("Sepse");
  });

  it("SX-66 sends selectScenario null for Manual mode from the open list", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await listed();
    fireEvent.click(radio("Manual mode"));
    await waitFor(() => {
      expect(fake.commands).toEqual([{ type: "selectScenario", scenarioId: null }]);
    });
    fake.setScenario(null);
    await waitFor(() => {
      expect(screen.queryByLabelText("Search scenarios")).toBeNull();
    });
    expect(radio("Manual mode").getAttribute("aria-checked")).toBe("true");
  });

  it("SX-66 ends the open list and shows the card of the new scenario when another panel chooses one", async () => {
    const { fake } = section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await listed();
    fake.setScenario(SUMMARY);
    const card = await screen.findByRole("region", { name: "Chosen scenario" });
    expect(card.textContent).toContain("ALS dospělý");
    expect(screen.queryByLabelText("Search scenarios")).toBeNull();
  });

  it("SX-66 starts the list again with an empty search and the first card open each time", async () => {
    section({ client: { scenario: POST_ROSC } });
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    const search = await screen.findByLabelText<HTMLInputElement>("Search scenarios");
    await listed();
    fireEvent.input(search, { target: { value: "ros" } });
    expect(await screen.findByRole("button", { name: "Péče po ROSC Chosen" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Péče po ROSC Chosen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    expect((await screen.findByLabelText<HTMLInputElement>("Search scenarios")).value).toBe("");
    await listed();
    expect(
      screen.getByRole("button", { name: /Cardiac arrest/u }).getAttribute("aria-expanded"),
    ).toBe("true");
    expect(screen.getByRole("button", { name: /After ROSC/u }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });
});

describe("SX-68 manual mode with a device", () => {
  it("SX-68 shows the rhythm the device shows under the description while a device is connected", () => {
    section({ models: ["monitor-l15"] });
    expect(screen.getByText(/^The device shows the starting state: .+\.$/u)).toBeTruthy();
  });

  it("SX-68 shows the line only with a device connected: not with none, and not with a lost one", () => {
    section();
    expect(screen.queryByText(/The device shows the starting state/u)).toBeNull();
    cleanup();
    section({ client: { devices: [monitor("monitor-l15", 0, false)] } });
    expect(screen.queryByText(/The device shows the starting state/u)).toBeNull();
  });

  it("SX-68 leaves the line out after the run started", async () => {
    const { fake } = section({ models: ["monitor-l15"] });
    expect(screen.getByText(/The device shows the starting state/u)).toBeTruthy();
    fake.startRun(1000);
    await waitFor(() => {
      expect(screen.queryByText(/The device shows the starting state/u)).toBeNull();
    });
    expect(screen.getByText(/with no tasks and no assessment/u)).toBeTruthy();
  });
});
