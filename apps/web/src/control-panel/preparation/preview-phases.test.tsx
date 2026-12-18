import { cleanup, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import type { DeviceActionType } from "@openresus/protocol";

import { renderWithCatalogues } from "../../i18n/catalogues.test-support.js";
import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { detailOf } from "../scenario/scenario-fixtures.test-support.js";
import { PreviewPhases } from "./PreviewPhases.js";
import STYLES from "./scenario-preview.module.css?raw";

import type { PhaseRates } from "./preview-phases-model.js";

afterEach(() => {
  cleanup();
});

const DETAIL = detailOf("als-adult");

/** Renders the section the way the preview does; the detail is left out to show the loading state. */
function renderPhases(
  detail: typeof DETAIL,
  deviceActions: readonly DeviceActionType[] = [],
  rates: PhaseRates = new Map(),
): void {
  renderWithCatalogues(() => (
    <PreviewPhases detail={detail} deviceActions={deviceActions} rates={rates} level="h4" />
  ));
}

/** Renders the section while the detail has not arrived. */
function renderLoading(): void {
  renderWithCatalogues(() => (
    <PreviewPhases
      detail={undefined}
      deviceActions={["defibrillate"]}
      rates={new Map()}
      level="h4"
    />
  ));
}

describe("SI-40 SI-44 the section Phases and transitions", () => {
  it("SI-40 is a section named by an h4 with the count, over an ordered list of the phases in file order", () => {
    renderPhases(DETAIL);
    const section = screen.getByRole("region", { name: "Phases and transitions · 3" });
    expect(within(section).getByRole("heading", { level: 4 }).textContent).toBe(
      "Phases and transitions · 3",
    );
    const list = within(section).getByRole("list");
    expect(list.tagName).toBe("OL");
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((item) => item.firstElementChild?.textContent),
    ).toEqual(["VF – 1. cyklus", "ROSC", "Asystolie"]);
  });

  it("SI-41 draws the title, the muted line 2 and a line per transition one under another, with the rate it is given", () => {
    renderPhases(DETAIL, [], new Map([["vf-first-cycle", 92]]));
    const [first] = screen.getAllByRole("listitem");
    const lines = [...(first?.children ?? [])].map((line) => line.textContent);
    expect(lines).toEqual([
      "VF – 1. cyklus",
      "Ventricular fibrillation (coarse) 92/min · 1 task",
      "→ ROSC · Výboj",
    ]);
    expect(declarationsOf(STYLES, ".phaseTitle").get("font-weight")).toBe("700");
    expect(declarationsOf(STYLES, ".phaseTitle + .phaseLine").get("color")).toBe(
      "var(--color-muted)",
    );
  });

  it("SI-41 SI-42 writes the ends and the danger word as bold error text, not as colour alone", () => {
    renderPhases(
      detailOf("with-deterioration", {
        phases: [
          {
            id: "a",
            title: "A",
            description: "",
            deterioration: false,
            rhythmId: "sinus",
            tasks: [],
            transitions: [{ to: "b", label: "Worse", source: "time", deterioration: true }],
          },
          {
            id: "b",
            title: "B",
            description: "",
            deterioration: true,
            rhythmId: "asystole",
            tasks: [],
            transitions: [],
          },
        ],
      }),
    );
    const word = screen.getByText("deterioration");
    expect(word.className).toContain("danger");
    expect(word.closest("li")?.textContent).toContain("→ B · Worse · deterioration");
    expect(screen.getByText("End of the branch (deterioration)")).toBeTruthy();
    expect(declarationsOf(STYLES, ".danger").get("color")).toBe("var(--color-error)");
    expect(declarationsOf(STYLES, ".danger").get("font-weight")).toBe("700");
  });

  it("SI-43 says what the monitor must be able to do under the list, and nothing without device actions", () => {
    renderPhases(DETAIL, ["defibrillate", "twelveLeadAcquired"]);
    expect(
      screen.getByText("The monitor must be able to: defibrillation and a 12-lead ECG."),
    ).toBeTruthy();
    cleanup();
    renderPhases(DETAIL, []);
    expect(screen.queryByText(/The monitor must be able to/u)).toBeNull();
  });

  it("SI-40 says the phases are loading while the detail has not arrived, with the heading and no list", () => {
    renderLoading();
    const section = screen.getByRole("region", { name: "Phases and transitions" });
    expect(within(section).getByRole("heading", { level: 4 }).textContent).toBe(
      "Phases and transitions",
    );
    expect(within(section).getByText("Loading the preview…")).toBeTruthy();
    expect(within(section).queryByRole("list")).toBeNull();
    expect(screen.queryByText(/The monitor must be able to/u)).toBeNull();
  });
});
