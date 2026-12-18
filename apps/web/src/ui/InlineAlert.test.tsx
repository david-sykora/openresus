import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { InlineAlert } from "./InlineAlert.js";
import STYLES from "./InlineAlert.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("LK-08 InlineAlert", () => {
  it("LK-08 gives an error the alert role, its text and a hidden alert icon", () => {
    render(() => <InlineAlert tone="error" text="No training has this code." />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("No training has this code.");
    const icon = alert.querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(icon?.getAttribute("data-icon")).toBe("alert-circle");
    expect(icon?.getAttribute("width")).toBe("20");
    expect(alert.className).toContain("error");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("LK-08 gives a status the status role, a neutral icon and no error class", () => {
    render(() => <InlineAlert tone="status" text="Creating the training." />);
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("Creating the training.");
    expect(status.querySelector("svg")?.getAttribute("data-icon")).toBe("info-circle");
    expect(status.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(status.className).not.toContain("error");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("LK-08 carries an id so that a field can describe itself with it", () => {
    render(() => <InlineAlert tone="error" text="Wrong." id="code-error" />);
    expect(screen.getByRole("alert").id).toBe("code-error");
  });

  it("LK-08 draws the error in the error colour at weight 500 and the status in ink, 15 px", () => {
    const alert = declarationsOf(STYLES, ".alert");
    expect(alert.get("font-size")).toBe("0.9375rem");
    expect(alert.get("color")).toBe("var(--color-ink)");
    expect(alert.get("display")).toBe("flex");
    expect(alert.get("gap")).toBe("var(--app-space-2)");
    const error = declarationsOf(STYLES, ".error");
    expect(error.get("color")).toBe("var(--color-error)");
    expect(error.get("font-weight")).toBe("500");
  });

  it("LK-08 keeps the icon out of the text flow so the text wraps under itself", () => {
    expect(declarationsOf(STYLES, ".icon").get("flex")).toBe("none");
    expect(declarationsOf(STYLES, ".text").get("min-width")).toBe("0");
  });
});
