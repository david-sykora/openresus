import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { App } from "../App.js";
import { createTestServices } from "../device-host/services.test-support.js";

beforeEach(() => {
  window.history.pushState({}, "", "/");
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("landing page on the design system", () => {
  it("LL-01 LL-15 uses the shared header in its plain variant", async () => {
    render(() => <App services={createTestServices().services} />);
    const header = await screen.findByRole("banner");
    expect(header.getAttribute("data-region")).toBe("header");
    expect(header.className).toContain("plain");
    expect(within(header).getByText("OpenResus").className).toContain("plainName");
  });

  it("LL-07 LL-09 LL-15 draws Connect and New training as the same ink button", async () => {
    render(() => <App services={createTestServices().services} />);
    const create = await screen.findByRole("button", { name: "New training" });
    const join = screen.getByRole("button", { name: "Connect" });
    expect(create.className).toContain("ink");
    expect(join.className).toContain("ink");
    expect(create.className).toContain("block");
    expect(create.className.includes("accent")).toBe(false);
    expect(join.className.includes("secondary")).toBe(false);
  });

  it("LL-06 LL-15 draws the code field as the code variant with the visible label", async () => {
    const { container } = render(() => <App services={createTestServices().services} />);
    const code = await screen.findByLabelText("Training code");
    expect(code.id).toBe("landing-code");
    expect(code.className).toContain("code");
    expect(code.className.includes("mono")).toBe(false);
    const label = container.querySelector("label[for='landing-code']");
    expect(label?.className).toContain("codeLabel");
    expect(label?.className.includes("hiddenLabel")).toBe(false);
  });

  it("LL-15 draws the language select with the globe and the theme as an icon button", async () => {
    const { container } = render(() => <App services={createTestServices().services} />);
    await screen.findByRole("banner");
    expect(container.querySelector("header svg[data-icon='globe']")).not.toBeNull();
    const theme = screen.getByRole("button", { name: /^Switch to (dark|light) mode$/u });
    expect(theme.className).toContain("iconOnly");
  });

  it("LL-15 has no card on the first screen", async () => {
    const { container } = render(() => <App services={createTestServices().services} />);
    await screen.findByRole("banner");
    expect(container.querySelector("[data-variant]")).toBeNull();
  });
});
