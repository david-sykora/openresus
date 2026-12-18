import { cleanup, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { viewOf } from "./view-fixtures.test-support.js";
import { renderView } from "./view.test-support.js";

afterEach(() => {
  cleanup();
});

describe("the language switch in the panel Tasks", () => {
  it("changes the names of the tasks and the yellow notes at once, with the same phase and marks", () => {
    const [locale, setLocale] = createSignal<"en" | "cs">("en");
    renderView({ view: viewOf({ phaseId: "rosc" }), localeSignal: locale });
    const english = screen.getByRole("button", { name: "Stabilise the blood pressure, not done" });
    expect(
      within(english).getByText(
        "After fluids or drugs, raise the pressure by hand in the patient card.",
      ),
    ).toBeTruthy();

    setLocale("cs");

    const czech = screen.getByRole("button", { name: "Stabilizovat krevní tlak, neprovedeno" });
    expect(
      within(czech).getByText("Po podání tekutin nebo léků zvyšte tlak ručně v kartě pacienta."),
    ).toBeTruthy();
    expect(screen.queryByText("Stabilise the blood pressure")).toBeNull();
  });
});
