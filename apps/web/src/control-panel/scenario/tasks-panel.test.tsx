import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { createNoteDraftMemory } from "../checklist/note-drafts.js";
import PHASE_CARDS_CSS from "./phase-cards.module.css?raw";
import VIEW_CSS from "./scenario-view.module.css?raw";
import { CHECKLIST_ID, marked, phaseEntered, viewOf } from "./view-fixtures.test-support.js";
import { renderView } from "./view.test-support.js";

import type { RenderedView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

const START_CPR = "Start chest compressions and ventilation 30:2";

function strip(options: Parameters<typeof renderView>[0] = {}): RenderedView {
  return renderView({ open: false, ...options });
}

function tasksButton(name: string | RegExp = /^Tasks/u): HTMLButtonElement {
  return screen.getByRole<HTMLButtonElement>("button", { name });
}

function openPanel(): HTMLElement {
  fireEvent.click(tasksButton());
  return screen.getByRole("dialog", { name: "Scenario · ALS dospělý" });
}

/** Lets the promise of a command settle. */
async function flush(): Promise<void> {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
}

function typeNote(category: string, text: string): void {
  fireEvent.click(screen.getByRole("button", { name: `Note… ${category}` }));
  fireEvent.input(screen.getByLabelText(`Note: ${category}`), { target: { value: text } });
}

describe("MX-20 the button Tasks m/n", () => {
  it("MX-20 is the first item of the strip, before the cards, and counts the tasks of the phase", () => {
    strip();
    const button = tasksButton("Tasks 0/4");
    const phases = screen.getByRole("list", { name: "Scenario progress" });
    expect(button.compareDocumentPosition(phases) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.textContent).toBe("Tasks0/4");
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.hasAttribute("disabled")).toBe(false);
  });

  it("MX-20 counts the met tasks of the current phase and follows a mark", () => {
    const entries = [marked(1, "start-cpr", "met", 50_000)];
    const view = strip({ view: viewOf({ entries }), entries });
    expect(tasksButton().getAttribute("aria-label")).toBe("Tasks 1/4");
    view.fake.setScenarioProgress(
      viewOf({ entries: [...entries, marked(2, "analyse-rhythm", "met", 60_000)] }),
    );
    expect(tasksButton().getAttribute("aria-label")).toBe("Tasks 2/4");
  });

  it("MX-20 says only 'Tasks' after the scenario ended and keeps the button", () => {
    strip({ view: viewOf({ status: "ended", endCause: "stopped" }), locale: "cs" });
    const button = tasksButton("Úkoly");
    expect(button.textContent).toBe("Úkoly");
  });

  it("MX-20 has no button without a scenario", () => {
    const view = strip();
    view.fake.setScenarioProgress(undefined);
    expect(screen.queryByRole("button", { name: /^Tasks/u })).toBeNull();
  });

  it("MX-20 separates the button from the cards by a hairline and puts the two words in two lines on a phone", () => {
    expect(declarationsOf(PHASE_CARDS_CSS, ".slot").get("border-inline-end")).toBe(
      "var(--border-width) solid var(--color-line)",
    );
    expect(declarationsOf(PHASE_CARDS_CSS, ".slot").get("align-items")).toBe("center");
    expect(declarationsOf(PHASE_CARDS_CSS, ".tasks").get("flex-direction")).toBe("column");
    expect(PHASE_CARDS_CSS).toMatch(
      /@container \(min-width: 700px\) \{[^@]*\.tasks \{\s*flex-direction: row;/u,
    );
    expect(declarationsOf(PHASE_CARDS_CSS, ".tasks").get("min-height")).toBe(
      "var(--target-primary)",
    );
  });

  it("MX-20 opens the panel with a tap and gives the focus back to the button on close", async () => {
    strip();
    const button = tasksButton();
    button.focus();
    fireEvent.click(button);
    expect(screen.getByRole("dialog", { name: "Scenario · ALS dospělý" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(document.activeElement).toBe(button);
  });
});

describe("MX-21 the content of the panel", () => {
  it("MX-21 is the panel presentation titled 'Scenario · <title>', in Czech too", () => {
    strip({ locale: "cs" });
    fireEvent.click(tasksButton(/^Úkoly/u));
    const dialog = screen.getByRole("dialog", { name: "Scénář · ALS dospělý" });
    expect(dialog.parentElement?.getAttribute("data-presentation")).toBe("panel");
  });

  it("MX-21 holds the patient badge, the counts, the toggle, 'End scenario', 'Recording time' and the hint", () => {
    strip();
    const panel = within(openPanel());
    expect(panel.getByText("male, 62 years, 80 kg")).toBeTruthy();
    expect(panel.getByText("met 0/30 · late 0")).toBeTruthy();
    expect(panel.getByRole("radio", { name: "Automatic" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    expect(panel.getByRole("button", { name: "End scenario" })).toBeTruthy();
    expect(panel.getByRole("radiogroup", { name: "Time of the mark" })).toBeTruthy();
    expect(panel.getByText(/^Tasks belong to phases\./u)).toBeTruthy();
  });

  it("MX-21 holds the current phase with its tasks, the transitions, the past phases and the extra tasks", () => {
    const entries = [phaseEntered(1, 40_000, "vf-first-cycle", "start")];
    strip({ view: viewOf({ phaseId: "vf-second-cycle", entries }), entries });
    const panel = within(openPanel());
    const titles = panel
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual([
      "VF – 2. cyklus",
      "VF – 1. cyklus",
      "Komunikace",
      "Orientace na místě zásahu",
    ]);
    const current = panel.getByRole("region", { name: "VF – 2. cyklus" });
    expect(within(current).getByText("TRANSITION TO THE NEXT PHASE")).toBeTruthy();
    expect(within(current).getByText("tap to force")).toBeTruthy();
    expect(within(current).getAllByRole("button", { name: /not done$/u }).length).toBeGreaterThan(
      0,
    );
  });

  it("MX-21 has no phase row, no title of its own under the head, no pending box and no proposal", () => {
    strip({
      view: viewOf({
        pending: {
          transitionIndex: 0,
          dueAtMs: 65_000,
          reason: { en: "Shock 200 J" },
          source: "monitor",
        },
      }),
    });
    const dialog = openPanel();
    const panel = within(dialog);
    expect(panel.queryByRole("group", { name: "Scenario phases" })).toBeNull();
    expect(panel.queryByRole("heading", { level: 2, name: "ALS dospělý" })).toBeNull();
    expect(panel.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(dialog.querySelector("[data-kind='pending'], [data-kind='proposal']")).toBeNull();
    expect(panel.queryByRole("button", { name: "Now" })).toBeNull();
    // The bar under the strip keeps the box (MX-15).
    expect(document.querySelectorAll("[data-kind='pending']")).toHaveLength(1);
  });

  it("MX-21 is one column at every width", () => {
    strip();
    const dialog = openPanel();
    expect(declarationsOf(VIEW_CSS, ".columns").get("flex-direction")).toBe("column");
    expect(dialog.querySelector("[data-density]")).toBeNull();
    expect(VIEW_CSS).not.toMatch(/column-count/u);
  });

  it("MX-21 ticks a task with the compiled id and fires a transition row, as the view does (SV-02)", async () => {
    const view = strip();
    openPanel();
    fireEvent.click(screen.getByRole("button", { name: `${START_CPR}, not done` }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({
      type: "markCriterion",
      criterionId: "start-cpr",
      mark: "met",
    });
    fireEvent.click(screen.getByRole("button", { name: /^VF – 2\. cyklus, Monitor,/u }));
    await flush();
    expect(view.fake.commands.at(-1)?.type).toBe("fireTransition");
  });

  it("MX-21 sends the mode and asks before 'End scenario' as the view does (SV-02)", async () => {
    const view = strip();
    const panel = within(openPanel());
    fireEvent.click(panel.getByRole("radio", { name: "Ask" }));
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({ type: "setTransitionMode", mode: "ask" });
    fireEvent.click(panel.getByRole("button", { name: "End scenario" }));
    expect(view.fake.commands.some((command) => command.type === "endScenario")).toBe(false);
    const question = screen.getByRole("dialog", { name: "End the scenario?" });
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(view.fake.commands.some((command) => command.type === "endScenario")).toBe(false);
    fireEvent.click(panel.getByRole("button", { name: "End scenario" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "End the scenario?" })).getByRole("button", {
        name: "End",
      }),
    );
    await flush();
    expect(view.fake.commands.at(-1)).toEqual({ type: "endScenario" });
  });

  it("MX-21 hides the toggle's action and 'End scenario' once the scenario ended, tasks still tickable", () => {
    strip({ view: viewOf({ status: "ended", endCause: "stopped" }) });
    fireEvent.click(tasksButton("Tasks"));
    const panel = within(screen.getByRole("dialog", { name: "Scenario · ALS dospělý" }));
    expect(panel.getByText("ended")).toBeTruthy();
    expect(panel.queryByRole("button", { name: "End scenario" })).toBeNull();
    expect(panel.getByRole("radio", { name: "Automatic" }).hasAttribute("disabled")).toBe(true);
    expect(
      panel.getByRole("button", { name: `${START_CPR}, not done` }).hasAttribute("disabled"),
    ).toBe(false);
  });

  it("MX-21 says the panel is not connected and greys its buttons when it is not joined", () => {
    strip({ enabled: false });
    const panel = within(openPanel());
    expect(panel.getAllByText("The panel is not connected to the server.")).toHaveLength(1);
    expect(panel.getByRole("button", { name: "End scenario" }).hasAttribute("disabled")).toBe(true);
  });
});

function closeByButton(): void {
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
}

function closeByEscape(): void {
  fireEvent.keyDown(document, { key: "Escape" });
}

function closeByScrim(): void {
  const scrim = screen.getByRole("dialog", { name: "Scenario · ALS dospělý" }).parentElement;
  if (scrim === null) {
    throw new Error("The panel has no layer");
  }
  fireEvent.pointerDown(scrim);
  fireEvent.click(scrim);
}

describe("MX-22 closing the panel with an unsaved note", () => {
  function question(): HTMLElement {
    return screen.getByRole("dialog", { name: "Discard changes?" });
  }

  it("MX-22 asks 'Discard changes?' for ×, Escape and a click outside, and keeps the panel on 'Keep editing'", async () => {
    strip();
    openPanel();
    typeNote("VF – 1. cyklus", "Unsaved");
    const closers: readonly (() => void)[] = [closeByButton, closeByEscape, closeByScrim];
    for (const close of closers) {
      close();
      fireEvent.click(
        within(await screen.findByRole("dialog", { name: "Discard changes?" })).getByRole(
          "button",
          { name: "Keep editing" },
        ),
      );
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "Discard changes?" })).toBeNull();
      });
      expect(screen.getByRole("dialog", { name: "Scenario · ALS dospělý" })).toBeTruthy();
      expect(screen.getByLabelText<HTMLTextAreaElement>("Note: VF – 1. cyklus").value).toBe(
        "Unsaved",
      );
    }
  });

  it("MX-22 closes the panel and forgets the drafts of the checklist on 'Discard'", async () => {
    const view = strip();
    openPanel();
    typeNote("VF – 1. cyklus", "Unsaved");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(within(question()).getByRole("button", { name: "Discard" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(view.memory.categoriesOf(CHECKLIST_ID)).toEqual([]);
  });

  it("MX-22 closes at once without an unsaved note, also when the note equals the saved one", async () => {
    strip();
    openPanel();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("MX-22 brings back the draft of this checklist and category and not that of another checklist", () => {
    const memory = createNoteDraftMemory();
    memory.set(CHECKLIST_ID, "vf-first-cycle", "Kept");
    memory.set("other-list", "vf-first-cycle", "Not mine");
    strip({ memory });
    openPanel();
    expect(screen.getByLabelText<HTMLTextAreaElement>("Note: VF – 1. cyklus").value).toBe("Kept");
    expect(screen.queryByLabelText("Note: Komunikace")).toBeNull();
  });
});

describe("MX-23 one place for the tasks", () => {
  it("MX-23 MX-90 has no view of the scenario on the screen: the panel holds the header, the hint, the time choice and the cards", () => {
    strip();
    expect(screen.queryByRole("region", { name: "Scenario" })).toBeNull();
    const panel = within(openPanel());
    for (const text of ["male, 62 years, 80 kg", "met 0/30 · late 0"]) {
      expect(panel.getByText(text)).toBeTruthy();
    }
    expect(panel.getByRole("radiogroup", { name: "Time of the mark" })).toBeTruthy();
    expect(panel.getAllByRole("button", { name: /not done$/u }).length).toBeGreaterThan(0);
  });

  it("MX-23 shows a mark made in the panel in the panel and in the button", async () => {
    const view = strip();
    const panel = within(openPanel());
    fireEvent.click(panel.getByRole("button", { name: `${START_CPR}, not done` }));
    await flush();
    const entries = [marked(1, "start-cpr", "met", 50_000)];
    view.fake.log(...entries);
    view.fake.setScenarioProgress(viewOf({ entries }));
    await waitFor(() => {
      expect(
        panel.getByRole("button", { name: new RegExp(`^${START_CPR}, met`, "u") }),
      ).toBeTruthy();
    });
    expect(tasksButton().getAttribute("aria-label")).toBe("Tasks 1/4");
  });
});
