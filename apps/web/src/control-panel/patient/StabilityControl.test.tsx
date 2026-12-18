import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithCatalogues } from "../../i18n/catalogues.test-support.js";
import { StabilityControl } from "./StabilityControl.js";

afterEach(() => {
  cleanup();
});

describe("StabilityControl", () => {
  it("selects nothing while the hemodynamic state is not set", () => {
    renderWithCatalogues(() => (
      <StabilityControl value={null} disabled={false} busy={false} onSet={() => undefined} />
    ));
    for (const name of ["Stable", "Unstable"]) {
      expect(screen.getByRole("radio", { name }).getAttribute("aria-checked")).toBe("false");
    }
  });

  it("selects the state the snapshot carries and reports a choice", () => {
    const onSet = vi.fn();
    renderWithCatalogues(() => (
      <StabilityControl value="unstable" disabled={false} busy={false} onSet={onSet} />
    ));
    expect(screen.getByRole("radio", { name: "Unstable" }).getAttribute("aria-checked")).toBe(
      "true",
    );
    fireEvent.click(screen.getByRole("radio", { name: "Stable" }));
    expect(onSet).toHaveBeenCalledWith("stable");
  });

  it("US-01 disables Stable and Unstable while not joined", () => {
    renderWithCatalogues(() => (
      <StabilityControl value={null} disabled={true} busy={false} onSet={() => undefined} />
    ));

    for (const name of ["Stable", "Unstable"]) {
      expect(screen.getByRole("radio", { name }).hasAttribute("disabled")).toBe(true);
    }
  });

  it("US-01 disables both options while a command is in flight", () => {
    renderWithCatalogues(() => (
      <StabilityControl value={null} disabled={false} busy={true} onSet={() => undefined} />
    ));

    for (const name of ["Stable", "Unstable"]) {
      expect(screen.getByRole("radio", { name }).hasAttribute("disabled")).toBe(true);
    }
  });
});
