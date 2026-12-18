import { cleanup, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { renderWithCatalogues } from "../../i18n/catalogues.test-support.js";
import { detailOf } from "../scenario/scenario-fixtures.test-support.js";
import { PreviewSections } from "./PreviewSections.js";

import type { ScenarioDetail } from "../client/scenario-catalogue.js";

afterEach(() => {
  cleanup();
});

function renderSections(detail: ScenarioDetail | undefined): void {
  renderWithCatalogues(() => <PreviewSections detail={detail} level="h4" />);
}

describe("SX-67 SI-63 the sections Key tasks and Team briefing of the preview", () => {
  it("SX-67 lists the key tasks under their heading", () => {
    renderSections(detailOf("als-adult"));
    expect(screen.getByRole("heading", { level: 4, name: "Key tasks" })).toBeTruthy();
    expect(screen.getByText("První výboj")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 4, name: "Briefing for the team" })).toBeTruthy();
  });

  it("SX-67 says the section loads while the detail has not arrived", () => {
    renderSections(undefined);
    expect(screen.getByRole("heading", { level: 4, name: "Key tasks" })).toBeTruthy();
    expect(screen.getByText("Loading the preview…")).toBeTruthy();
  });

  it("SI-63 leaves the section Key tasks out when the scenario names none, and keeps the briefing", () => {
    renderSections(detailOf("import-0a1b2c3d", { keyTasks: [] }));
    expect(screen.queryByRole("heading", { name: "Key tasks" })).toBeNull();
    expect(screen.queryAllByRole("list")).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 4, name: "Briefing for the team" })).toBeTruthy();
  });

  it("SI-63 leaves it out when no named key task is among the tasks", () => {
    renderSections(detailOf("import-0a1b2c3d", { keyTasks: ["no-such-task"] }));
    expect(screen.queryByRole("heading", { name: "Key tasks" })).toBeNull();
  });
});
