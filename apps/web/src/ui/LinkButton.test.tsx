import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { LinkButton, isExternalHref } from "./LinkButton.js";
import STYLES from "./LinkButton.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("LK-06 LinkButton", () => {
  it("LK-06 is a button of type button without an address and calls onClick", () => {
    const onClick = vi.fn();
    render(() => <LinkButton label="About the app" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "About the app" });
    expect(button.tagName).toBe("BUTTON");
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("LK-06 does not fail on a click without a handler", () => {
    render(() => <LinkButton label="About the app" />);
    fireEvent.click(screen.getByRole("button", { name: "About the app" }));
    expect(screen.getByRole("button", { name: "About the app" })).toBeTruthy();
  });

  it("LK-06 is a link when an address is given and opens an internal one in the same tab", () => {
    render(() => <LinkButton label="Details" href="/about" />);
    const link = screen.getByRole("link", { name: "Details" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/about");
    expect(link.hasAttribute("target")).toBe(false);
    expect(link.hasAttribute("rel")).toBe(false);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("LK-06 opens an external address in a new tab with rel noopener noreferrer", () => {
    render(() => <LinkButton label="Source" href="https://example.org/repo" />);
    const link = screen.getByRole("link", { name: "Source" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("LK-06 tells external addresses from internal ones", () => {
    expect(isExternalHref("https://example.org")).toBe(true);
    expect(isExternalHref("http://example.org")).toBe(true);
    expect(isExternalHref("mailto:a@example.org")).toBe(true);
    expect(isExternalHref("//example.org/x")).toBe(true);
    expect(isExternalHref("/about")).toBe(false);
    expect(isExternalHref("about")).toBe(false);
    expect(isExternalHref("?view=more")).toBe(false);
    expect(isExternalHref("#top")).toBe(false);
  });

  it("LK-06 passes aria-expanded, aria-controls, aria-current and aria-describedby to a button", () => {
    render(() => (
      <LinkButton
        label="How it works"
        expanded={false}
        controls="steps"
        current="step"
        describedBy="hint"
        id="toggle"
      />
    ));
    const button = screen.getByRole("button", { name: "How it works" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe("steps");
    expect(button.getAttribute("aria-current")).toBe("step");
    expect(button.getAttribute("aria-describedby")).toBe("hint");
    expect(button.id).toBe("toggle");
  });

  it("LK-06 passes the same attributes to a link and leaves them out when not given", () => {
    render(() => (
      <LinkButton label="Page" href="/p" expanded controls="r" current="page" describedBy="d" />
    ));
    const link = screen.getByRole("link", { name: "Page" });
    expect(link.getAttribute("aria-expanded")).toBe("true");
    expect(link.getAttribute("aria-controls")).toBe("r");
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(link.getAttribute("aria-describedby")).toBe("d");
    cleanup();
    render(() => <LinkButton label="Plain" />);
    const plain = screen.getByRole("button", { name: "Plain" });
    for (const name of ["aria-expanded", "aria-controls", "aria-current", "aria-describedby"]) {
      expect(plain.hasAttribute(name), name).toBe(false);
    }
  });

  it("LK-06 draws a leading and a trailing icon hidden from assistive technology", () => {
    render(() => (
      <LinkButton
        label="Close"
        leadingIcon={<svg data-icon="lead" />}
        trailingIcon={<svg data-icon="trail" />}
      />
    ));
    const button = screen.getByRole("button", { name: "Close" });
    const icons = button.querySelectorAll("[aria-hidden='true']");
    expect(icons).toHaveLength(2);
    expect(icons[0]?.querySelector("svg")?.getAttribute("data-icon")).toBe("lead");
    expect(icons[1]?.querySelector("svg")?.getAttribute("data-icon")).toBe("trail");
    expect(button.firstElementChild).toBe(icons[0]);
    expect(button.lastElementChild).toBe(icons[1]);
  });

  it("LK-06 draws no icon box without an icon", () => {
    render(() => <LinkButton label="Plain" />);
    expect(screen.getByRole("button").querySelector("[aria-hidden]")).toBeNull();
  });

  it("LK-06 gives the compact size its class and no class for the normal size", () => {
    render(() => <LinkButton label="Normal" />);
    expect(screen.getByRole("button", { name: "Normal" }).className).not.toContain("compact");
    cleanup();
    render(() => <LinkButton label="Close" compact />);
    expect(screen.getByRole("button", { name: "Close" }).className).toContain("compact");
  });

  it("LK-06 draws the action underlined with a 4 px offset, 15 px semibold, 48 px high (44 px compact)", () => {
    const link = declarationsOf(STYLES, ".link");
    expect(link.get("text-decoration")).toBe("underline");
    expect(link.get("text-underline-offset")).toBe("0.25rem");
    expect(link.get("font-size")).toBe("0.9375rem");
    expect(link.get("font-weight")).toBe("600");
    expect(link.get("min-height")).toBe("3rem");
    expect(link.get("color")).toBe("var(--color-ink)");
    expect(link.get("width")).toBe("fit-content");
    expect(declarationsOf(STYLES, ".compact").get("min-height")).toBe("var(--control-md)");
  });

  it("LK-06 shows the 3 px ink ring on keyboard focus", () => {
    const ring = declarationsOf(STYLES, ".link:focus-visible");
    expect(ring.get("outline")).toBe("var(--focus-ring-width) solid var(--color-ink)");
    expect(ring.get("outline-offset")).toBe("var(--focus-ring-offset)");
  });
});
