import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import type { InstructorCommand } from "@openresus/protocol";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import PHASE_CARDS_CSS from "./phase-cards.module.css?raw";
import { RunStrip } from "./RunStrip.js";
import { progressOf, renderWithClient } from "./scenario.test-support.js";
import { jumpCommandOf } from "./use-strip-controls.js";

import type { CommandOutcome } from "../client/instructor-session-client.js";
import type { Rendered } from "./scenario.test-support.js";

afterEach(() => {
  cleanup();
});

const CHECKLIST_ID = "scenario:als-adult:v2";

const PENDING = {
  pending: {
    transitionIndex: 0,
    toTitle: "VF – 3. cyklus",
    reason: "Výboj 200 J",
    remainingMs: 5_000,
  },
};

const PROPOSAL = {
  mode: "ask",
  proposal: { transitionIndex: 2, toTitle: "ROSC", reason: "Obnovení oběhu" },
};

interface StripOptions {
  readonly enabled?: boolean;
  readonly drafts?: boolean;
  /** Another bar stands first: the lost connection or the ended run (MX-83, MX-85). */
  readonly barHidden?: boolean;
}

function strip(
  overrides: Readonly<Record<string, unknown>> = {},
  options: StripOptions = {},
): Rendered {
  return renderWithClient(
    (fake) => (
      <RunStrip
        client={fake.client}
        enabled={options.enabled ?? true}
        hasDrafts={() => options.drafts ?? false}
        barHidden={options.barHidden}
      />
    ),
    { client: { scenarioProgress: progressOf(overrides), checklistId: CHECKLIST_ID } },
  );
}

function cardButton(name: RegExp): HTMLButtonElement {
  return within(
    screen.getByRole("list", { name: "Scenario progress" }),
  ).getByRole<HTMLButtonElement>("button", { name });
}

function sent(rendered: Rendered): readonly InstructorCommand[] {
  return rendered.fake.commands;
}

/** Lets the awaited answer of a command arrive, so that the buttons are free again. */
async function answered(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await Promise.resolve();
  }
}

describe("MX-10 the strip exists with a scenario only", () => {
  it("MX-10 shows the list of phases with a scenario and nothing without one", () => {
    const rendered = strip();
    expect(screen.getByRole("list", { name: "Scenario progress" })).toBeTruthy();
    rendered.fake.setScenarioProgress(undefined);
    expect(screen.queryByRole("list", { name: "Scenario progress" })).toBeNull();
    expect(document.querySelector("[data-region='phases']")).toBeNull();
  });

  it("MX-10 puts the strip and the bar in the grid areas of the run screen", () => {
    expect(declarationsOf(PHASE_CARDS_CSS, ".strip").get("grid-area")).toBe("strip");
  });
});

describe("MX-11 the cards", () => {
  it("MX-11 draws one card per phase in the order of the scenario", () => {
    strip();
    const names = within(screen.getByRole("list", { name: "Scenario progress" }))
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(names).toEqual([
      "✓ · VF – 1. cyklusVentricular fibrillation (coarse)",
      "2 · VF – 2. cyklusVentricular fibrillation (coarse)AUTOFirst shock",
      "3 · ROSCSinus rhythm · HR 100 · NIBP 90/60AUTOFourth shock",
      "4 · AsystolieAsystoledeteriorationAUTO5 minutes in this phase without ROSC",
    ]);
  });

  it("MX-11 makes a card 138 px wide, 158 px from 700 px, and lets only the row scroll sideways", () => {
    expect(declarationsOf(PHASE_CARDS_CSS, ".strip").get("--card-width")).toBe("8.625rem");
    expect(PHASE_CARDS_CSS).toMatch(
      /@container \(min-width: 700px\) \{\s*\.strip \{\s*--card-width: 9\.875rem;/u,
    );
    const row = declarationsOf(PHASE_CARDS_CSS, ".row");
    expect(row.get("overflow-x")).toBe("auto");
    expect(row.get("min-width")).toBe("0");
    expect(declarationsOf(PHASE_CARDS_CSS, ".item").get("flex")).toBe("0 0 var(--card-width)");
    expect(declarationsOf(PHASE_CARDS_CSS, ".card").get("min-height")).toBe(
      "var(--target-primary)",
    );
  });

  it("MX-11 scrolls the row smoothly and instantly under prefers-reduced-motion", () => {
    expect(declarationsOf(PHASE_CARDS_CSS, ".row").get("scroll-behavior")).toBe("smooth");
    const reduced = PHASE_CARDS_CSS.slice(
      PHASE_CARDS_CSS.indexOf("@media (prefers-reduced-motion"),
    );
    expect(reduced).toMatch(/\.row \{\s*scroll-behavior: auto;/u);
  });

  it("MX-11 scrolls the new current card into view when the phase changes, and only the row", () => {
    const rendered = strip();
    const row = screen.getByRole("list", { name: "Scenario progress" });
    Object.defineProperty(row, "clientWidth", { value: 300 });
    within(row)
      .getAllByRole("button")
      .forEach((button, index) => {
        Object.defineProperty(button, "offsetLeft", { value: index * 100 });
        Object.defineProperty(button, "offsetWidth", { value: 90 });
      });
    const before = window.scrollY;
    const phases = progressOf().phases.map((phase, index) => ({
      ...phase,
      state: index < 3 ? "past" : "current",
    }));
    rendered.fake.setScenarioProgress(
      progressOf({
        phases,
        current: { ...progressOf().current, id: "asystole", title: "Asystolie" },
      }),
    );
    expect(row.scrollLeft).toBe(90);
    expect(window.scrollY).toBe(before);
  });
});

describe("MX-12 MX-13 what a card says and its state", () => {
  it("MX-12 shows the tag with the word AUTO in the mode auto and the label alone in the mode ask", () => {
    strip();
    const card = cardButton(/^2\. /u);
    expect(within(card).getByText("AUTO")).toBeTruthy();
    expect(within(card).getByText("First shock")).toBeTruthy();
    cleanup();
    strip({ mode: "ask" });
    const asking = cardButton(/^2\. /u);
    expect(within(asking).queryByText("AUTO")).toBeNull();
    expect(within(asking).getByText("First shock")).toBeTruthy();
  });

  it("MX-12 cuts line 2 and the tag with an ellipsis", () => {
    for (const rule of [".setsText", ".tagLabel", ".heading"]) {
      const css = declarationsOf(PHASE_CARDS_CSS, rule);
      expect(css.get("text-overflow")).toBe("ellipsis");
      expect(css.get("white-space")).toBe("nowrap");
    }
  });

  it("MX-13 marks the current card with aria-current, a past card with the check and a future card neither", () => {
    strip();
    expect(cardButton(/^2\. /u).getAttribute("aria-current")).toBe("step");
    expect(cardButton(/^1\. /u).getAttribute("data-state")).toBe("past");
    expect(cardButton(/^1\. /u).textContent).toContain("✓ · VF – 1. cyklus");
    expect(cardButton(/^3\. /u).getAttribute("aria-current")).toBeNull();
    expect(cardButton(/^3\. /u).getAttribute("data-state")).toBe("future");
    expect(
      declarationsOf(PHASE_CARDS_CSS, '.card[data-state="past"]').get("background-color"),
    ).toBe("var(--color-raised)");
    expect(declarationsOf(PHASE_CARDS_CSS, '.card[data-state="current"]').get("border-color")).toBe(
      "var(--color-ink)",
    );
  });

  it("MX-13 draws a deterioration card with a dashed danger border and says the word, not colour alone", () => {
    strip();
    const card = cardButton(/^4\. /u);
    expect(card.getAttribute("data-deterioration")).toBe("true");
    expect(within(card).getByText("deterioration")).toBeTruthy();
    const css = declarationsOf(PHASE_CARDS_CSS, '.card[data-deterioration="true"]');
    expect(css.get("border-style")).toBe("dashed");
    expect(css.get("border-color")).toBe("var(--color-danger)");
  });

  it("MX-13 leaves the row out of the tab order while a card can take the focus", () => {
    strip();
    expect(
      screen.getByRole("list", { name: "Scenario progress" }).getAttribute("tabindex"),
    ).toBeNull();
  });

  it("MX-13 disables every card after the end of the scenario and keeps the marks", () => {
    strip({ status: "ended", endText: null });
    const cards = within(
      screen.getByRole("list", { name: "Scenario progress" }),
    ).getAllByRole<HTMLButtonElement>("button");
    expect(cards.every((card) => card.disabled)).toBe(true);
    expect(cards[0]?.textContent).toContain("✓");
    expect(cards[1]?.getAttribute("aria-current")).toBe("step");
    // The row stays reachable by the keyboard while no card can take the focus.
    expect(screen.getByRole("list", { name: "Scenario progress" }).getAttribute("tabindex")).toBe(
      "0",
    );
  });
});

describe("MX-14 the jump", () => {
  it("MX-14 opens 'Go to the phase …?' with what the phase sets and sends fireTransition for a listed transition", async () => {
    const rendered = strip();
    fireEvent.click(cardButton(/^3\. /u));
    const dialog = await screen.findByRole("dialog", { name: "Go to the phase ROSC?" });
    expect(within(dialog).getByText("SETS")).toBeTruthy();
    expect(within(dialog).getByText("Sinus rhythm · HR 100 · NIBP 90/60")).toBeTruthy();
    expect(within(dialog).queryByText(/Unsent changes/u)).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Go" }));
    await answered();
    expect(sent(rendered)).toEqual([{ type: "fireTransition", transitionIndex: 2 }]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("MX-14 sends goToPhase when no listed transition of the current phase leads there", () => {
    const rendered = strip();
    fireEvent.click(cardButton(/^1\. /u));
    fireEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(sent(rendered)).toEqual([{ type: "goToPhase", phaseId: "vf-first-cycle" }]);
  });

  it("MX-14 chooses the command by the listed transitions of the current phase", () => {
    const view = progressOf();
    const [first, , third] = view.phases;
    if (first === undefined || third === undefined) {
      throw new Error("The fixture has fewer than three phases");
    }
    expect(jumpCommandOf(view, third.id)).toEqual({ type: "fireTransition", transitionIndex: 2 });
    expect(jumpCommandOf(view, first.id)).toEqual({ type: "goToPhase", phaseId: first.id });
  });

  it("MX-14 cancels with 'Cancel' and with Escape and gives the focus back to the card", async () => {
    const rendered = strip();
    const card = cardButton(/^3\. /u);
    card.focus();
    fireEvent.click(card);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(card);
    fireEvent.click(card);
    await screen.findByRole("dialog");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(document.activeElement).toBe(card);
    expect(sent(rendered)).toEqual([]);
  });

  it("MX-14 does nothing on a tap on the current card", () => {
    const rendered = strip();
    fireEvent.click(cardButton(/^2\. /u));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sent(rendered)).toEqual([]);
  });

  it("MX-14 says that unsent changes are discarded only while the screen reports drafts", async () => {
    strip({}, { drafts: true });
    fireEvent.click(cardButton(/^3\. /u));
    const dialog = await screen.findByRole("dialog");
    expect(
      within(dialog).getByText("Unsent changes to the vital signs will be discarded."),
    ).toBeTruthy();
  });

  it("MX-14 asks in a dialog that is centred from 700 px and a bottom sheet below", () => {
    strip();
    fireEvent.click(cardButton(/^3\. /u));
    expect(document.querySelector("dialog")?.className).toContain("adaptive");
  });
});

describe("MX-15 the bar under the strip", () => {
  it("MX-15 shows the pending transition with the countdown, 'Cancel' and 'Now'", async () => {
    const rendered = strip(PENDING);
    const bar = screen.getByRole("group", { name: /^TRANSITION · AUTOMATIC IN/u });
    expect(bar.textContent).toContain("TRANSITION · AUTOMATIC IN 0:05");
    expect(within(bar).getByText("→ VF – 3. cyklus")).toBeTruthy();
    expect(bar.textContent).toContain("Why: Výboj 200 J");
    expect(within(bar).getByText("0:05").getAttribute("aria-hidden")).toBe("true");
    rendered.clock.advanceBy(3_000);
    expect(bar.textContent).toContain("0:02");
    fireEvent.click(within(bar).getByRole("button", { name: "Now" }));
    await answered();
    fireEvent.click(within(bar).getByRole("button", { name: "Cancel" }));
    expect(sent(rendered)).toEqual([
      { type: "fireTransition", transitionIndex: 0 },
      { type: "rejectTransition" },
    ]);
  });

  it("MX-15 shows a proposal as a polite status with 'Reject' and 'Confirm' and no countdown", async () => {
    const rendered = strip(PROPOSAL);
    const bar = screen
      .getAllByRole("status")
      .find((candidate) => candidate.getAttribute("data-kind") === "proposal");
    if (bar === undefined) {
      throw new Error("The proposal bar is missing");
    }
    expect(bar.textContent).toContain(
      "PROPOSED TRANSITION TO THE NEXT PHASE · WAITING FOR CONFIRMATION",
    );
    expect(bar.textContent).not.toMatch(/\d:\d\d/u);
    fireEvent.click(within(bar).getByRole("button", { name: "Confirm" }));
    await answered();
    fireEvent.click(within(bar).getByRole("button", { name: "Reject" }));
    expect(sent(rendered)).toEqual([{ type: "confirmTransition" }, { type: "rejectTransition" }]);
  });

  it("MX-83 MX-85 draws no bar of the scenario while the bar of the shell stands, and the cards stay", () => {
    strip({ pending: PENDING.pending }, { barHidden: true });
    expect(screen.queryByRole("group", { name: /^TRANSITION · AUTOMATIC IN/u })).toBeNull();
    expect(screen.queryByRole("button", { name: "Now" })).toBeNull();
    expect(screen.getByRole("list", { name: "Scenario progress" })).toBeTruthy();
  });

  it("MX-15 tints the bar of a deterioration target in the danger colour", () => {
    strip({
      proposal: { transitionIndex: 1, toTitle: "Asystolie", reason: "Bez výboje 5 minut" },
      current: {
        ...progressOf().current,
        transitions: progressOf().current.transitions,
      },
    });
    const bar = document.querySelector<HTMLElement>("[data-kind='proposal']");
    expect(bar?.getAttribute("data-deterioration")).toBe("true");
  });

  it("MX-15 makes the bar inert under a modal like the rest of the page", () => {
    strip(PENDING);
    expect(document.querySelector("[data-kind='pending']")?.hasAttribute("data-modal-inert")).toBe(
      true,
    );
    expect(document.querySelector("[data-region='phases']")?.hasAttribute("data-modal-inert")).toBe(
      true,
    );
    cleanup();
    strip({ overridden: true });
    expect(document.querySelector("[data-kind='override']")?.hasAttribute("data-modal-inert")).toBe(
      true,
    );
  });

  it("MX-15 has no bar without a pending transition, a proposal or a change by hand", () => {
    strip();
    expect(document.querySelector("[data-kind]:not(button)")).toBeNull();
    expect(screen.queryByRole("button", { name: "Now" })).toBeNull();
  });
});

describe("MX-16 the bar of a manual change", () => {
  it("MX-16 says what was changed by hand and sets the patient from the phase on a tap", () => {
    const rendered = strip({ overridden: true });
    const bar = screen.getByRole("group", { name: /^Changed by hand/u });
    expect(bar.textContent).toContain("Changed by hand: patient. The scenario goes on.");
    fireEvent.click(within(bar).getByRole("button", { name: "Set from the phase" }));
    expect(sent(rendered)).toEqual([{ type: "setPatientFromPhase" }]);
  });

  it("MX-16 shows nothing while the scenario drives the patient and nothing after its end", () => {
    strip();
    expect(screen.queryByRole("button", { name: "Set from the phase" })).toBeNull();
    cleanup();
    strip({ status: "ended", overridden: true });
    expect(screen.queryByRole("button", { name: "Set from the phase" })).toBeNull();
  });
});

describe("MX-17 one command at a time, refusals and the link", () => {
  it("MX-17 greys the cards and the buttons of the bar while an answer is awaited and frees them after it", async () => {
    const answers: ((outcome: CommandOutcome) => void)[] = [];
    const rendered = renderWithClient(
      (fake) => (
        <RunStrip
          client={{
            ...fake.client,
            send: (command) => {
              fake.commands.push(command);
              return new Promise<CommandOutcome>((resolve) => {
                answers.push(resolve);
              });
            },
          }}
          enabled
        />
      ),
      { client: { scenarioProgress: progressOf(PENDING), checklistId: CHECKLIST_ID } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Now" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Now" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Now" }).getAttribute("aria-busy")).toBe("true");
    expect(cardButton(/^3\. /u).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(cardButton(/^3\. /u));
    expect(sent(rendered)).toHaveLength(1);
    answers[0]?.({ ok: true });
    await waitFor(() => {
      expect(cardButton(/^3\. /u).disabled).toBe(false);
    });
  });

  it("MX-17 says the refusal of the session in words in the live region", async () => {
    const rendered = strip({ overridden: true });
    rendered.fake.outcome = { ok: false, error: "conflict", message: "scenarioEnded" };
    fireEvent.click(screen.getByRole("button", { name: "Set from the phase" }));
    expect(await screen.findByText("The scenario has already ended.")).toBeTruthy();
  });

  it("MX-17 disables every control and says why when the panel is not joined", () => {
    const rendered = strip(PENDING, { enabled: false });
    for (const button of screen.getAllByRole<HTMLButtonElement>("button")) {
      // "Tasks m/n" opens the panel, which shows the same words and disables its own buttons
      // (MX-20).
      expect(button.disabled).toBe(button.getAttribute("aria-haspopup") !== "dialog");
    }
    expect(screen.getByText("The panel is not connected to the server.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Now" }));
    expect(sent(rendered)).toEqual([]);
  });
});
