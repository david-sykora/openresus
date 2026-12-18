import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext } from "../../i18n/translator-context.js";
import { declarationsOf } from "../../styles/css-rules.test-support.js";
import STYLES from "./units-dialog.module.css?raw";
import { UnitsContext, createUnitsStore } from "./units-store.js";
import { UnitsDialog } from "./UnitsDialog.js";

import type { UnitsStore } from "./units-store.js";

afterEach(() => {
  cleanup();
});

function open(locale: "en" | "cs" = "en"): UnitsStore {
  const data = new Map<string, string>();
  const units = createUnitsStore({
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  });
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale, catalogues })}>
      <UnitsContext.Provider value={units}>
        <UnitsDialog open onClose={() => undefined} />
      </UnitsContext.Provider>
    </TranslatorContext.Provider>
  ));
  return units;
}

describe("the units dialog", () => {
  it("PV-10 has three rows: a bold name, a muted caption and a segmented control", () => {
    open();
    const dialog = screen.getByRole("dialog", { name: "Units" });
    const rows = within(dialog).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => within(row).getAllByRole("radio").length)).toEqual([2, 2, 2]);
    const text = rows.map((row) => row.textContent);
    expect(text[0]).toContain("EtCO2");
    expect(text[0]).toContain("capnometry");
    expect(text[1]).toContain("Temperature");
    expect(text[1]).toContain("body temperature");
    expect(text[2]).toContain("Blood pressure");
    expect(text[2]).toContain("NIBP");
    expect(text[2]).not.toContain("invasive");
    expect(declarationsOf(STYLES, ".name").get("font-weight")).toBe("700");
    expect(declarationsOf(STYLES, ".caption").get("color")).toBe("var(--color-muted)");
    expect(declarationsOf(STYLES, ".row").get("border-block-end")).toBe(
      "var(--border-width) solid var(--color-line)",
    );
  });

  it("PV-10 offers mmHg or kPa for EtCO2, °C or °F for temperature and mmHg or kPa for blood pressure", () => {
    open();
    const dialog = screen.getByRole("dialog", { name: "Units" });
    const choices = within(dialog)
      .getAllByRole("listitem")
      .map((row) =>
        within(row)
          .getAllByRole("radio")
          .map((radio) => radio.textContent),
      );
    expect(choices).toEqual([
      ["mmHg", "kPa"],
      ["°C", "°F"],
      ["mmHg", "kPa"],
    ]);
  });

  it("PV-10 marks the chosen unit and changes only the unit of its row", () => {
    const units = open();
    const dialog = screen.getByRole("dialog", { name: "Units" });
    const rows = within(dialog).getAllByRole("listitem");
    const checked = (): (string | null)[][] =>
      rows.map((row) =>
        within(row)
          .getAllByRole("radio")
          .filter((radio) => radio.getAttribute("aria-checked") === "true")
          .map((radio) => radio.textContent),
      );
    expect(checked()).toEqual([["mmHg"], ["°C"], ["mmHg"]]);
    fireEvent.click(within(rows[2] ?? dialog).getByRole("radio", { name: "kPa" }));
    expect(units.units()).toEqual({ etco2: "mmHg", temperature: "C", bloodPressure: "kPa" });
    fireEvent.click(within(rows[1] ?? dialog).getByRole("radio", { name: "°F" }));
    fireEvent.click(within(rows[0] ?? dialog).getByRole("radio", { name: "kPa" }));
    expect(units.units()).toEqual({ etco2: "kPa", temperature: "F", bloodPressure: "kPa" });
    expect(checked()).toEqual([["kPa"], ["°F"], ["kPa"]]);
  });

  it("PV-10 says the units apply to this browser and that the monitor screen follows its profile, with one close", () => {
    open("cs");
    const dialog = screen.getByRole("dialog", { name: "Jednotky" });
    expect(
      within(dialog).getByText(
        "Platí pro tento ovládací panel (tento prohlížeč). Jednotky na obrazovce monitoru určuje jeho profil nastavení.",
      ),
    ).toBeTruthy();
    expect(within(dialog).getAllByRole("button", { name: "Zavřít" })).toHaveLength(1);
  });
});
