import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { sheetLayout } from "./sheet-layout.js";
import { openSheet, renderBar } from "./sheet.test-support.js";

afterEach(() => {
  cleanup();
});

/** Lets the promise of a command settle. */
async function flush(): Promise<void> {
  for (let step = 0; step < 10; step += 1) {
    await Promise.resolve();
  }
}

function openMoreDrugs(locale: "en" | "cs" = "en"): HTMLElement {
  renderBar({ locale });
  const english = locale === "en";
  fireEvent.click(screen.getByRole("button", { name: english ? /^\+ Event/u : /^\+ Událost/u }));
  const sheet = screen.getByRole("dialog", {
    name: english ? "Record an event" : "Zapsat událost",
  });
  fireEvent.click(
    within(sheet).getByRole("button", {
      name: english ? "Search the catalogue…" : "Vyhledat v katalogu…",
    }),
  );
  return screen.getByRole("dialog", { name: english ? "More drugs" : "Další léky" });
}

function tileNames(dialog: HTMLElement): string[] {
  return within(dialog)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent)
    .filter((name) => name !== "Close" && name !== "Zavřít");
}

describe("more drugs dialog", () => {
  it("MD-04 shows a tile for each further drug and dose in catalogue order, then the tile for another drug", () => {
    const dialog = openMoreDrugs();
    const names = tileNames(dialog);
    expect(names).toEqual([
      "Lidocaine 100 mg",
      "Lidocaine 50 mg",
      "Atropine 0.5 mg",
      "Atropine 1 mg",
      "Calcium chloride 10 ml 10%",
      "Sodium bicarbonate 50 ml 8.4%",
      "Sodium bicarbonate 100 ml 8.4%",
      "+ Other drug…",
    ]);
    const doses = sheetLayout().furtherDrugs.flatMap((item) => item.doses);
    expect(names).toHaveLength(doses.length + 1);
  });

  it("MD-04 shows the name, the dose and the tally on a tile", () => {
    const dialog = openMoreDrugs();
    const tile = within(dialog).getByRole("button", { name: "Atropine 1 mg" });
    expect(within(tile).getByText("Atropine")).toBeTruthy();
    expect(within(tile).getByText("1 mg")).toBeTruthy();
    expect(within(tile).getByText("not given yet")).toBeTruthy();
  });

  it("MD-04 keeps the route and the search field next to the tiles", () => {
    const dialog = openMoreDrugs();
    expect(within(dialog).getByRole("searchbox", { name: "Search drug…" })).toBeTruthy();
    expect(within(dialog).getByRole("radiogroup", { name: "Route" })).toBeTruthy();
  });

  it("MD-04 filters the tiles by the drug name and keeps the tile for another drug", () => {
    const dialog = openMoreDrugs();
    fireEvent.input(within(dialog).getByRole("searchbox"), { target: { value: " ATRO " } });
    expect(tileNames(dialog)).toEqual(["Atropine 0.5 mg", "Atropine 1 mg", "+ Other drug…"]);
    expect(within(dialog).queryByText("No drug matches the search.")).toBeNull();
  });

  it("MD-04 writes the doses in the language of the viewer", () => {
    const dialog = openMoreDrugs("cs");
    fireEvent.input(within(dialog).getByRole("searchbox"), { target: { value: "atropin" } });
    expect(tileNames(dialog)).toEqual(["Atropin 0,5 mg", "Atropin 1 mg", "+ Jiný lék…"]);
  });

  it("MD-04 search ignores case and diacritics in the translated name", () => {
    const dialog = openMoreDrugs("cs");
    fireEvent.input(within(dialog).getByRole("searchbox"), { target: { value: "VAPENATY" } });
    expect(tileNames(dialog)).toEqual(["Chlorid vápenatý 10 ml 10 %", "+ Jiný lék…"]);
  });

  it("MD-04 shows a muted line and only the tile for another drug when nothing matches", () => {
    const dialog = openMoreDrugs();
    fireEvent.input(within(dialog).getByRole("searchbox"), { target: { value: "zzz" } });
    expect(tileNames(dialog)).toEqual(["+ Other drug…"]);
    expect(within(dialog).getByText("No drug matches the search.")).toBeTruthy();
  });

  it("MD-04 opens the form for another drug in place of the grid and returns with Back", () => {
    const dialog = openMoreDrugs();
    fireEvent.click(within(dialog).getByRole("button", { name: "+ Other drug…" }));
    expect(within(dialog).getByLabelText("Drug name")).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Atropine 1 mg" })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Back" }));
    expect(within(dialog).getByRole("button", { name: "Atropine 1 mg" })).toBeTruthy();
    expect(within(dialog).queryByLabelText("Drug name")).toBeNull();
  });

  it("MD-04 a tile records the drug, the dose and the route of the sheet and closes the dialog", async () => {
    const bar = renderBar();
    const sheet = openSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "Search the catalogue…" }));
    const dialog = screen.getByRole("dialog", { name: "More drugs" });
    fireEvent.click(within(dialog).getByRole("radio", { name: "i.o." }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Lidocaine 50 mg" }));
    await flush();
    expect(bar.fake.commands.at(-1)).toEqual({
      type: "recordEvent",
      catalogueItemId: "lidocaine",
      doseText: "50 mg",
      route: "io",
    });
    expect(screen.queryByRole("dialog", { name: "More drugs" })).toBeNull();
  });

  it("MD-04 marks a tile busy while its command is in flight", async () => {
    const dialog = openMoreDrugs();
    const tile = within(dialog).getByRole("button", { name: "Atropine 1 mg" });
    expect(tile.getAttribute("aria-busy")).toBe("false");
    fireEvent.click(tile);
    expect(tile.getAttribute("aria-busy")).toBe("true");
    await flush();
  });

  it("MD-04 disables the tiles while recording is not possible", () => {
    const bar = renderBar();
    const sheet = openSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "Search the catalogue…" }));
    const dialog = screen.getByRole("dialog", { name: "More drugs" });
    bar.setEnabled(false);
    expect(
      within(dialog).getByRole("button", { name: "Atropine 1 mg" }).hasAttribute("disabled"),
    ).toBe(true);
    expect(
      within(dialog).getByRole("button", { name: "+ Other drug…" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("bar action under an open dialog", () => {
  it("closes the open dialogs and opens a fresh sheet when the bar opens the sheet again", () => {
    openMoreDrugs();
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /^\+ Event/u }));
    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(1);
    expect(screen.getByRole("dialog", { name: "Record an event" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "More drugs" })).toBeNull();
  });

  it("lets the other bar controls run while a dialog is open", () => {
    const bar = renderBar();
    openSheet();
    fireEvent.click(screen.getByRole("button", { name: /^CPR/u }));
    expect(bar.fake.commands.at(-1)).toMatchObject({ type: "setFlags" });
    expect(screen.getByRole("dialog", { name: "Record an event" })).toBeTruthy();
  });
});
