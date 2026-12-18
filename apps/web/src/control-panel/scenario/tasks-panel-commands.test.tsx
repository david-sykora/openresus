import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { viewOf } from "./view-fixtures.test-support.js";
import { renderView } from "./view.test-support.js";

import type { RenderedView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

/** Lets the awaited answer of a command arrive, so that the buttons are free again. */
async function answered(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await Promise.resolve();
  }
}

function sent(view: RenderedView): unknown[] {
  return view.fake.commands;
}

describe("SV-02 the mode toggle in the panel", () => {
  it("SV-02 sends setTransitionMode with the chosen mode", async () => {
    const view = renderView();
    fireEvent.click(screen.getByRole("radio", { name: "Ask" }));
    await answered();
    expect(sent(view)).toEqual([{ type: "setTransitionMode", mode: "ask" }]);
    fireEvent.click(screen.getByRole("radio", { name: "Automatic" }));
    await answered();
    expect(sent(view).at(-1)).toEqual({ type: "setTransitionMode", mode: "auto" });
  });

  it("SV-02 shows the mode the scenario is in", () => {
    renderView({ view: viewOf({ mode: "ask" }) });
    expect(screen.getByRole("radio", { name: "Ask" }).getAttribute("aria-checked")).toBe("true");
  });
});

describe("SV-02 End scenario", () => {
  it("SV-02 asks first and ends the scenario only after the confirmation", async () => {
    const view = renderView();
    fireEvent.click(screen.getByRole("button", { name: "End scenario" }));
    const dialog = screen.getByRole("dialog", { name: "End the scenario?" });
    expect(
      within(dialog).getByText(
        "You then control the rhythm and the vital signs, and the run goes on.",
      ),
    ).toBeTruthy();
    expect(sent(view)).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    await answered();
    expect(sent(view)).toEqual([{ type: "endScenario" }]);
    expect(screen.queryByRole("dialog", { name: "End the scenario?" })).toBeNull();
  });

  it("SV-02 sends nothing on Cancel or Escape and gives the focus back to the button", () => {
    const view = renderView();
    const opener = screen.getByRole("button", { name: "End scenario" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "End the scenario?" })).getByRole("button", {
        name: "Cancel",
      }),
    );
    expect(screen.queryByRole("dialog", { name: "End the scenario?" })).toBeNull();
    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole("dialog", { name: "End the scenario?" }), {
      key: "Escape",
    });
    expect(sent(view)).toEqual([]);
    expect(document.activeElement).toBe(opener);
  });

  it("SV-02 asks the same question from the end block of the card", () => {
    const view = renderView({
      view: viewOf({ phaseId: "handover", status: "ended", endCause: "finished" }),
    });
    const card = screen.getByRole("region", { name: "Předání" });
    fireEvent.click(within(card).getByRole("button", { name: "End scenario" }));
    expect(screen.getByRole("dialog", { name: "End the scenario?" })).toBeTruthy();
    expect(sent(view)).toEqual([]);
  });
});

describe("SV-02 refusals and waiting", () => {
  it("SV-02 says in words, in the live region, why the session refused a command", async () => {
    const view = renderView();
    view.fake.outcome = { ok: false, error: "conflict", message: "scenarioEnded" };
    fireEvent.click(screen.getByRole("radio", { name: "Ask" }));
    await answered();
    expect(screen.getByText("The scenario has already ended.")).toBeTruthy();
    const live = screen.getAllByRole("status").find((region) => region.textContent !== "");
    expect(live?.getAttribute("aria-live")).toBe("polite");
  });

  it("SV-02 disables the buttons while the answer to a command is awaited", async () => {
    renderView();
    const end = screen.getByRole("button", { name: "End scenario" });
    fireEvent.click(screen.getByRole("radio", { name: "Ask" }));
    expect(end.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByRole("button", { name: /^VF – 2\. cyklus, Monitor,/u }).hasAttribute("disabled"),
    ).toBe(true);
    await answered();
    expect(end.hasAttribute("disabled")).toBe(false);
  });

  it("SV-02 disables the controls while the panel is not joined", () => {
    renderView({ enabled: false });
    expect(screen.getByRole("button", { name: "End scenario" }).hasAttribute("disabled")).toBe(
      true,
    );
    expect(screen.getByRole("radio", { name: "Ask" }).hasAttribute("disabled")).toBe(true);
  });

  it("SV-02 forces a tapped transition with fireTransition", async () => {
    const view = renderView();
    fireEvent.click(screen.getByRole("button", { name: /^ROSC, Instructor,/u }));
    await answered();
    expect(sent(view)).toEqual([{ type: "fireTransition", transitionIndex: 2 }]);
  });
});
