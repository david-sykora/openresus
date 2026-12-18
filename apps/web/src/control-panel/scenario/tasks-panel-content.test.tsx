import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import TOKENS_CSS from "../../styles/tokens.css?raw";
import CHECK_BOX_CSS from "../checklist/check-box.module.css?raw";
import VIEW_CSS from "./scenario-view.module.css?raw";
import { marked, phaseEntered, shock, viewOf } from "./view-fixtures.test-support.js";
import { renderView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

describe("SV-01 the header of the panel", () => {
  it("SV-01 shows the title in the head of the panel, the patient badge, the counts, the mode toggle and 'End scenario'", () => {
    renderView();
    expect(screen.getByRole("heading", { level: 2, name: "Scenario · ALS dospělý" })).toBeTruthy();
    expect(screen.getByText("male, 62 years, 80 kg")).toBeTruthy();
    expect(screen.getByText("met 0/30 · late 0")).toBeTruthy();
    const mode = screen.getByRole("radiogroup", { name: "Transitions between phases" });
    expect(
      within(mode).getByRole("radio", { name: "Automatic" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(within(mode).getByRole("radio", { name: "Ask" }).getAttribute("aria-checked")).toBe(
      "false",
    );
    expect(screen.getByRole("button", { name: "End scenario" })).toBeTruthy();
  });

  it("SV-01 says the same in Czech", () => {
    renderView({ locale: "cs" });
    expect(screen.getByText("muž, 62 let, 80 kg")).toBeTruthy();
    expect(screen.getByText("splněno 0/30 · pozdě 0")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Ptát se" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ukončit scénář" })).toBeTruthy();
    expect(screen.getByText(/^Úkoly patří k fázím\./u)).toBeTruthy();
  });

  it("SV-01 counts the met and late tasks of the whole scenario from the view", () => {
    const entries = [
      phaseEntered(1, 40_000, "vf-first-cycle", "start"),
      shock(2, 170_000),
      marked(3, "start-cpr", "met", 50_000),
    ];
    renderView({ view: viewOf({ entries, scenarioMs: 130_000 }), entries, nowMs: 200_000 });
    expect(screen.getByText("met 2/30 · late 1")).toBeTruthy();
  });
});

describe("SV-01 the letter box", () => {
  it("SV-01 draws the letter box of a card 36 px square", () => {
    const letter = declarationsOf(VIEW_CSS, ".letter");
    expect(letter.get("width")).toBe("var(--control-sm)");
    expect(letter.get("height")).toBe("var(--control-sm)");
    expect(declarationsOf(TOKENS_CSS, ":root").get("--control-sm")).toBe("2.25rem");
  });
});

describe("SV-01 the cards", () => {
  it("SV-01 shows the current phase first with its description, its tasks and the transitions of the card", () => {
    renderView();
    const current = screen.getByRole("region", { name: "VF – 1. cyklus" });
    expect(within(current).getByText("Current phase · 1:00")).toBeTruthy();
    expect(within(current).getByText(/^Pacient bez vědomí/u)).toBeTruthy();
    expect(within(current).getAllByRole("button", { name: /not done$/u })).toHaveLength(4);
    expect(within(current).getByText("TRANSITION TO THE NEXT PHASE")).toBeTruthy();
    expect(within(current).getByText("tap to force")).toBeTruthy();
    expect(
      within(current).getByRole("button", { name: /^VF – 2\. cyklus, Monitor,/u }),
    ).toBeTruthy();
  });

  it("SV-01 puts the past phases under the current one and the extra groups last", () => {
    const entries = [phaseEntered(1, 40_000, "vf-first-cycle", "start")];
    renderView({ view: viewOf({ phaseId: "vf-after-third-shock", entries }), entries });
    const titles = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(titles).toEqual([
      "VF po 3. výboji",
      "VF – 1. cyklus",
      "VF – 2. cyklus",
      "VF po 2. výboji",
      "Komunikace",
      "Orientace na místě zásahu",
    ]);
  });

  it("SV-01 draws a group of extra tasks with the initial of its title and the line of the scenario", () => {
    renderView();
    const group = screen.getByRole("region", { name: "Komunikace" });
    expect(within(group).getByText("K")).toBeTruthy();
    expect(
      within(group).getByText("more tasks outside the phases · categories of the scenario"),
    ).toBeTruthy();
    expect(within(group).getAllByRole("button", { name: /not done$/u })).toHaveLength(3);
  });

  it("SV-01 shows only the tasks not met or late in a past phase and all of them after 'Show all'", () => {
    const entries = [
      phaseEntered(1, 40_000, "vf-first-cycle", "start"),
      marked(2, "start-cpr", "met", 45_000),
      marked(3, "analyse-rhythm", "met", 46_000),
      marked(4, "vascular-access", "notMet", 47_000),
    ];
    renderView({ view: viewOf({ phaseId: "vf-second-cycle", entries }), entries });
    const past = screen.getByRole("region", { name: "VF – 1. cyklus" });
    expect(within(past).getAllByRole("button", { name: /not done$|not met$/u })).toHaveLength(2);
    expect(within(past).queryByRole("button", { name: /^Start chest compressions/u })).toBeNull();
    fireEvent.click(within(past).getByRole("button", { name: "Show all VF – 1. cyklus" }));
    expect(within(past).getByRole("button", { name: /^Start chest compressions/u })).toBeTruthy();
    fireEvent.click(within(past).getByRole("button", { name: "Hide met VF – 1. cyklus" }));
    expect(within(past).queryByRole("button", { name: /^Start chest compressions/u })).toBeNull();
  });

  it("SV-01 dims a past card with a recessed surface, not with opacity, and gives the current one an accent edge", () => {
    expect(
      declarationsOf(VIEW_CSS, '.cardWrap[data-kind="past"] > *').get("background-color"),
    ).toBe("var(--color-bg)");
    expect(VIEW_CSS).not.toMatch(/opacity\s*:/u);
    expect(declarationsOf(VIEW_CSS, '.cardWrap[data-kind="current"] > *').get("border-color")).toBe(
      "var(--color-accent)",
    );
  });

  it("SV-01 stacks the cards in one column", () => {
    expect(declarationsOf(VIEW_CSS, ".columns").get("flex-direction")).toBe("column");
    expect(VIEW_CSS).not.toMatch(/column-count/u);
  });

  it("SV-03 draws the check box 30 px", () => {
    expect(declarationsOf(CHECK_BOX_CSS, ".box").get("width")).toBe("30px");
    expect(declarationsOf(CHECK_BOX_CSS, ".box").get("height")).toBe("30px");
  });
});

describe("SV-01 the end of the story and of the scenario", () => {
  it("MX-18 shows no pending box and no proposal in the panel: the bar under the phase strip does", () => {
    renderView({
      view: viewOf({
        pending: {
          transitionIndex: 0,
          dueAtMs: 65_000,
          reason: { en: "Shock 200 J" },
          source: "monitor",
        },
      }),
    });
    const panel = screen.getByRole("dialog");
    expect(panel.querySelector("[data-kind='pending']")).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Now" })).toBeNull();
    cleanup();
    renderView({
      view: viewOf({
        mode: "ask",
        proposal: { transitionIndex: 0, reason: { en: "Shock 200 J" }, source: "monitor" },
      }),
    });
    const askPanel = screen.getByRole("dialog");
    expect(askPanel.querySelector("[data-kind='proposal']")).toBeNull();
    expect(within(askPanel).queryByRole("button", { name: "Confirm" })).toBeNull();
  });

  it("SV-01 shows the end block of a story that ended and still offers the transitions of no phase", () => {
    const view = viewOf({ phaseId: "handover", status: "ended", endCause: "finished" });
    renderView({ view });
    const current = screen.getByRole("region", { name: "Předání" });
    expect(within(current).getByText(/^End of the scenario\./u)).toBeTruthy();
    expect(within(current).getByRole("button", { name: "End scenario" })).toBeTruthy();
    expect(within(current).queryByText("tap to force")).toBeNull();
  });

  it("SV-01 freezes the panel of a scenario the instructor ended: badge, no button, no transitions, tasks still tickable", () => {
    const view = viewOf({ status: "ended", endCause: "stopped" });
    renderView({ view });
    expect(screen.getByText("ended")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "End scenario" })).toBeNull();
    expect(screen.queryByText("TRANSITION TO THE NEXT PHASE")).toBeNull();
    expect(screen.getByRole("radio", { name: "Automatic" }).hasAttribute("disabled")).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "Start chest compressions and ventilation 30:2, not done" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
});

describe("SV-01 the manual mode", () => {
  it("SV-01 renders nothing in the panel without a scenario", () => {
    const { fake } = renderView();
    fake.setScenarioProgress(undefined);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
