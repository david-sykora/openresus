import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderOnClient } from "../patient/pacing/pacing.test-support.js";
import { MoreMenu } from "./MoreMenu.js";

import type { RenderedOnClient } from "../patient/pacing/pacing.test-support.js";

afterEach(() => {
  cleanup();
});

interface Handlers {
  readonly debriefing: ReturnType<typeof vi.fn>;
  readonly ended: ReturnType<typeof vi.fn>;
}

function mount(locale: "en" | "cs" = "en"): RenderedOnClient & Handlers {
  const debriefing = vi.fn();
  const ended = vi.fn();
  const rendered = renderOnClient(
    (fake, enabled) => (
      <MoreMenu
        client={fake.client}
        enabled={enabled()}
        onShowDebriefing={debriefing}
        onRunEnded={ended}
      />
    ),
    { locale },
  );
  return { ...rendered, debriefing, ended };
}

function open(): void {
  fireEvent.click(screen.getByRole("button", { name: /^(More|Více)$/u }));
}

function itemNames(): readonly (string | null)[] {
  return screen.getAllByRole("menuitem").map((item) => item.textContent);
}

describe("MX-86 the items of More", () => {
  it("MX-86 lists QR, Debriefing, Language, Units, the theme, About, then End run and End training", () => {
    mount();
    open();
    expect(itemNames()).toEqual([
      "Connection QR",
      "Debriefing",
      "Language",
      "Units",
      expect.stringMatching(/ theme$/u),
      "About",
      "End run",
      "End training",
    ]);
  });

  it("MX-86 lists the items in Czech in the same order", () => {
    mount("cs");
    open();
    expect(itemNames()).toEqual([
      "QR připojení",
      "Debriefing",
      "Jazyk",
      "Jednotky",
      expect.stringMatching(/ téma$/u),
      "O aplikaci",
      "Ukončit běh",
      "Ukončit trénink",
    ]);
  });

  it("MX-86 draws one separator before the two danger items and marks both in the danger tone", () => {
    mount();
    open();
    const separators = screen.getAllByRole("separator");
    expect(separators).toHaveLength(1);
    expect(separators[0]?.nextElementSibling).toBe(
      screen.getByRole("menuitem", { name: "End run" }),
    );
    expect(screen.getByRole("menuitem", { name: "End run" }).getAttribute("data-tone")).toBe(
      "danger",
    );
    expect(screen.getByRole("menuitem", { name: "End training" }).getAttribute("data-tone")).toBe(
      "danger",
    );
    expect(screen.getByRole("menuitem", { name: "About" }).getAttribute("data-tone")).toBeNull();
  });

  it("MX-86 offers End run only while the run is running: not in preparation and not after the end", () => {
    const rendered = mount();
    open();
    expect(screen.queryByRole("menuitem", { name: "End run" })).not.toBeNull();
    rendered.fake.endRun(10_000);
    expect(screen.queryByRole("menuitem", { name: "End run" })).toBeNull();
    expect(
      screen
        .getByRole("menuitem", { name: "End training" })
        .previousElementSibling?.getAttribute("role"),
    ).toBe("separator");
  });

  it("MX-86 shows the debriefing with the Debriefing item", () => {
    const { debriefing } = mount();
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "Debriefing" }));
    expect(debriefing).toHaveBeenCalledTimes(1);
  });

  it("MX-86 asks 'End the run?' with a danger confirmation before it sends endRun and tells the owner once it was accepted", async () => {
    const { fake, ended } = mount();
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "End run" }));
    const dialog = screen.getByRole("dialog", { name: "End the run?" });
    expect(within(dialog).getByText("The run stops. The training stays open.")).toBeTruthy();
    expect(fake.commands.filter((command) => command.type === "endRun")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    expect(fake.commands.at(-1)).toEqual({ type: "endRun" });
    await vi.waitFor(() => {
      expect(ended).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("MX-83 does not tell the owner when the server refused End run", async () => {
    const { fake, ended } = mount();
    fake.outcome = { ok: false, error: "conflict" };
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "End run" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "End" }));
    await Promise.resolve();
    await Promise.resolve();
    expect(fake.commands.at(-1)).toEqual({ type: "endRun" });
    expect(ended).not.toHaveBeenCalled();
  });

  it("MX-86 asks 'End the training?' before it sends endSession and does not open the debriefing for it", async () => {
    const { fake, ended } = mount();
    open();
    fireEvent.click(screen.getByRole("menuitem", { name: "End training" }));
    const dialog = screen.getByRole("dialog", { name: "End the training?" });
    expect(fake.commands.filter((command) => command.type === "endSession")).toHaveLength(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "End" }));
    expect(fake.commands.at(-1)).toEqual({ type: "endSession" });
    await Promise.resolve();
    expect(ended).not.toHaveBeenCalled();
  });

  it("MX-86 opens the language and units dialogs and the About dialog", () => {
    mount();
    for (const [item, dialog] of [
      ["Language", "Language"],
      ["Units", "Units"],
      ["About", "About"],
    ] as const) {
      open();
      fireEvent.click(screen.getByRole("menuitem", { name: item }));
      expect(screen.getByRole("dialog", { name: dialog })).toBeTruthy();
      fireEvent.keyDown(document.body, { key: "Escape" });
    }
  });

  it("MX-85 disables the two end items while the panel is not joined and keeps the others", () => {
    const rendered = mount();
    rendered.setEnabled(false);
    open();
    expect(screen.getByRole("menuitem", { name: "End run" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("menuitem", { name: "End training" }).hasAttribute("disabled")).toBe(
      true,
    );
    for (const name of ["Connection QR", "Debriefing", "Language", "Units", "About"]) {
      expect(screen.getByRole("menuitem", { name }).hasAttribute("disabled")).toBe(false);
    }
  });
});
