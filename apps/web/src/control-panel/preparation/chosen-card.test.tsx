import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { catalogueOf, detailOf, listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { SUMMARY } from "../scenario/scenario.test-support.js";
import CARD from "./chosen-card.module.css?raw";
import { renderSection } from "./scenario-section.test-support.js";

import type { Rendered } from "../scenario/scenario.test-support.js";
import type { SectionOptions } from "./scenario-section.test-support.js";

afterEach(() => {
  cleanup();
});

const ITEMS = [
  listItemOf("als-adult", {
    title: "ALS dospělý",
    summary: "Muž (62) se zhroutil při námaze.",
    taskCount: 22,
    autoTaskCount: 3,
    phaseCount: 3,
    deviceActions: ["analysisStarted", "defibrillate", "twelveLeadAcquired"],
  }),
];

const CATALOGUE = catalogueOf(
  ITEMS,
  ITEMS.map((item) => detailOf(item.id, { title: item.title })),
);

/** The section of a training whose scenario is already chosen: the card stands under the mode choice. */
function chosen(options: Partial<SectionOptions> = {}): Rendered {
  return renderSection({ catalogue: CATALOGUE, client: { scenario: SUMMARY }, ...options });
}

/** The card, once it has appeared. */
function card(): Promise<HTMLElement> {
  return screen.findByRole("region", { name: "Chosen scenario" });
}

describe("SX-65 the card of the chosen scenario", () => {
  it("SX-65 is a labelled section with the small label, the title as an h3, the meta and Change, in a 2 px ink frame", async () => {
    chosen();
    const section = await card();
    expect(within(section).getByText("Chosen scenario").tagName).toBe("SPAN");
    expect(
      await within(section).findByRole("heading", { level: 3, name: "ALS dospělý" }),
    ).toBeTruthy();
    expect(within(section).getByText("Male 62 years · 3 phases · ~25 min")).toBeTruthy();
    const change = within(section).getByRole("button", { name: "Change" });
    expect(change.className).toContain("outline");
    expect(declarationsOf(CARD, ".card").get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(declarationsOf(CARD, ".card").get("border-radius")).toBe("var(--radius-sm)");
    expect(screen.queryByRole("button", { name: "Manual mode" })?.closest("section")).not.toBe(
      section,
    );
  });

  it("SX-65 says what the device will show once it connects while no device is connected, and what it shows once one is", async () => {
    chosen();
    expect(
      await screen.findByText(/^Once a device connects, it shows the starting state: .+\.$/u),
    ).toBeTruthy();
    expect(screen.queryByText(/^The device shows the starting state/u)).toBeNull();
    cleanup();
    chosen({ models: ["monitor-l15"] });
    expect(await screen.findByText(/^The device shows the starting state: .+\.$/u)).toBeTruthy();
    expect(screen.queryByText(/^Once a device connects/u)).toBeNull();
  });

  it("SX-65 leaves the start-rhythm line out until the detail has loaded", async () => {
    chosen({
      catalogue: {
        list: (locale) => CATALOGUE.list(locale),
        detail: () => new Promise(() => undefined),
      },
    });
    await card();
    expect(screen.queryByText(/starting state/u)).toBeNull();
    expect(screen.getAllByText("Loading the preview…")).toHaveLength(2);
  });

  it("SX-65 shows Transitions between phases with Automatic and Ask, 48 px high, and follows the mode of session:state", async () => {
    const { fake } = chosen();
    const section = await card();
    const group = within(section).getByRole("radiogroup", { name: "Transitions between phases" });
    expect(group.className).toContain("comfortable");
    expect(
      within(group)
        .getAllByRole("radio")
        .map((radio) => radio.textContent),
    ).toEqual(["Automatic", "Ask"]);
    fake.setScenario({ ...SUMMARY, mode: "ask" });
    await waitFor(() => {
      expect(screen.getByRole("radio", { name: "Ask" }).getAttribute("aria-checked")).toBe("true");
    });
  });

  it("SX-65 sends setTransitionMode and says in an alert under the choice why the server refused", async () => {
    const { fake } = chosen();
    await card();
    fireEvent.click(screen.getByRole("radio", { name: "Ask" }));
    await waitFor(() => {
      expect(fake.commands).toEqual([{ type: "setTransitionMode", mode: "ask" }]);
    });
    fake.outcome = { ok: false, error: "conflict", message: "runStarted" };
    fireEvent.click(screen.getByRole("radio", { name: "Automatic" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
  });

  it("SX-65 shows a choice made on another panel, and the card of another scenario replaces it", async () => {
    const { fake } = chosen({ client: { scenario: null } });
    fake.setScenario(SUMMARY);
    const section = await card();
    expect(await within(section).findByRole("heading", { name: "ALS dospělý" })).toBeTruthy();
  });

  it("SX-73 greys the transitions with the banner as their description while the panel reconnects, and leaves Change and the preview usable", async () => {
    const { fake } = chosen();
    await card();
    fake.setLink("reconnecting");
    await waitFor(() => {
      expect(screen.getByRole<HTMLButtonElement>("radio", { name: "Ask" }).disabled).toBe(true);
    });
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Change" }).disabled).toBe(false);
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: "Scenario preview" }).disabled,
    ).toBe(false);
  });

  it("SX-72 has neither Change nor the transitions nor a start-rhythm line after the run started, and the preview still folds", async () => {
    const { fake } = chosen();
    await card();
    fake.startRun(1000);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
    });
    expect(screen.queryByRole("radiogroup", { name: "Transitions between phases" })).toBeNull();
    expect(screen.queryByText(/starting state/u)).toBeNull();
    const toggle = screen.getByRole("button", { name: "Scenario preview" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
  });

  it("SX-65 shows the id of a scenario the list does not know, with the line that says so", async () => {
    chosen({
      catalogue: catalogueOf([], []),
    });
    const section = await card();
    expect(within(section).getByRole("heading", { level: 3 }).textContent).toBe("als-adult");
    expect(await within(section).findByRole("alert")).toBeTruthy();
  });
});

describe("SX-67 Scenario preview", () => {
  it("SX-67 is open whenever the card appears, with the meta, the story, the key tasks, the briefing and the phases in this order", async () => {
    chosen();
    const section = await card();
    const toggle = within(section).getByRole("button", { name: "Scenario preview" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(
      await within(section).findByText("Male, 62 years, 80 kg · 22 tasks · 3 automatic"),
    ).toBeTruthy();
    expect(within(section).getByText("Muž (62) se zhroutil při námaze.")).toBeTruthy();
    const tasks = within(section).getByRole("heading", { level: 4, name: "Key tasks" });
    expect(tasks).toBeTruthy();
    expect(await within(section).findByText("První výboj")).toBeTruthy();
    const briefing = within(section).getByRole("heading", {
      level: 4,
      name: "Briefing for the team",
    });
    expect(within(section).getByText("Muž se zhroutil, svědci volají 155.")).toBeTruthy();
    const phases = within(section).getByRole("heading", {
      level: 4,
      name: "Phases and transitions · 3",
    });
    expect(tasks.compareDocumentPosition(briefing)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(briefing.compareDocumentPosition(phases)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("SI-40 has no line Course: the phases stand in their own section", async () => {
    chosen();
    const section = await card();
    await within(section).findByRole("heading", { level: 4, name: "Phases and transitions · 3" });
    expect(within(section).queryByText("Course:")).toBeNull();
    expect(within(section).queryByText(/starting with the phase/u)).toBeNull();
  });

  it("SI-40 SI-43 shows the phases and what the monitor must do from the list item once the detail has loaded, and nothing of them when the preview is folded", async () => {
    chosen();
    const section = await card();
    const heading = await within(section).findByRole("heading", {
      level: 4,
      name: "Phases and transitions · 3",
    });
    expect(within(section).getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
    expect(
      within(section).getByText(
        "The monitor must be able to: defibrillation, AED rhythm analysis, and a 12-lead ECG.",
      ),
    ).toBeTruthy();
    const toggle = within(section).getByRole("button", { name: "Scenario preview" });
    fireEvent.click(toggle);
    expect(document.getElementById(toggle.getAttribute("aria-controls") ?? "")?.hidden).toBe(true);
    expect(heading.isConnected).toBe(false);
    expect(
      within(section).queryByRole("heading", { level: 4, name: "Phases and transitions · 3" }),
    ).toBeNull();
  });

  it("SX-67 folds and opens with its toggle, which has aria-expanded and controls its region", async () => {
    chosen();
    const section = await card();
    const toggle = within(section).getByRole("button", { name: "Scenario preview" });
    const region = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(region?.hidden).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(region?.hidden).toBe(true);
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("SX-67 does not store the open state: the preview is open again when the card appears again", async () => {
    chosen();
    fireEvent.click(await screen.findByRole("button", { name: "Scenario preview" }));
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    await screen.findByLabelText("Search scenarios");
    fireEvent.click(await screen.findByRole("button", { name: / Chosen$/u }));
    expect(
      (await screen.findByRole("button", { name: "Scenario preview" })).getAttribute(
        "aria-expanded",
      ),
    ).toBe("true");
  });

  it("SX-67 says the key tasks and the phases are loading until the detail arrives, and shows the meta and the story already", async () => {
    chosen({
      catalogue: {
        list: (locale) => CATALOGUE.list(locale),
        detail: () => new Promise(() => undefined),
      },
    });
    const section = await card();
    expect(within(section).getAllByText("Loading the preview…")).toHaveLength(2);
    expect(await within(section).findByText("Muž (62) se zhroutil při námaze.")).toBeTruthy();
    expect(within(section).queryByRole("heading", { name: "Briefing for the team" })).toBeNull();
  });

  it("SX-67 says that the preview could not be loaded and reads it again with Try again", async () => {
    let calls = 0;
    chosen({
      catalogue: {
        list: (locale) => CATALOGUE.list(locale),
        detail: (id, locale) => {
          calls += 1;
          return calls === 1 ? Promise.resolve(undefined) : CATALOGUE.detail(id, locale);
        },
      },
    });
    const section = await card();
    expect(await within(section).findByText("The preview could not be loaded.")).toBeTruthy();
    expect(within(section).queryByText("Loading the preview…")).toBeNull();
    fireEvent.click(within(section).getByRole("button", { name: "Try again" }));
    expect(
      await within(section).findByRole("heading", { name: "Briefing for the team" }),
    ).toBeTruthy();
    expect(within(section).queryByText("The preview could not be loaded.")).toBeNull();
    expect(calls).toBe(2);
  });
});
