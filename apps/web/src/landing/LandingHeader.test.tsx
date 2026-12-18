import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { LandingHeader } from "./LandingHeader.js";

afterEach(() => {
  cleanup();
});

describe("LandingHeader", () => {
  it("LL-41 LL-01 shows the ECG logo tile before the name as text, the language select with a globe and the theme icon button, and no heading, About button or link", () => {
    render(() => <LandingHeader />);
    const header = screen.getByRole("banner");
    expect(within(header).getByText("OpenResus").tagName).toBe("SPAN");
    expect(within(header).queryByRole("heading")).toBeNull();
    const logo = header.querySelector("svg[data-icon='logo']");
    expect(logo?.getAttribute("aria-hidden")).toBe("true");
    expect(logo?.parentElement?.nextElementSibling).toBe(within(header).getByText("OpenResus"));
    expect(header.querySelector("svg[data-icon='globe']")).not.toBeNull();
    expect(within(header).getByLabelText("Language").tagName).toBe("SELECT");
    expect(within(header).getByRole("button", { name: "Switch to light mode" })).toBeTruthy();
    expect(within(header).queryByRole("link")).toBeNull();
    expect(within(header).getAllByRole("button")).toHaveLength(1);
  });

  it("LL-01 offers the three languages by their own names, in the order English, Czech, Ukrainian", () => {
    render(() => <LandingHeader />);
    const options = [...screen.getByLabelText("Language").querySelectorAll("option")].map(
      (option) => option.textContent,
    );
    expect(options).toEqual(["English", "Čeština", "Українська"]);
  });

  it("LL-01 puts the language before the theme button in the reading order", () => {
    render(() => <LandingHeader />);
    const language = screen.getByLabelText("Language");
    const theme = screen.getByRole("button", { name: "Switch to light mode" });
    expect(language.compareDocumentPosition(theme) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
