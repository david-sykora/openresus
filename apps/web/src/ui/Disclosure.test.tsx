import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf, parseRules } from "../styles/css-rules.test-support.js";
import { Disclosure, DisclosureRegion, DisclosureToggle } from "./Disclosure.js";
import STYLES from "./Disclosure.module.css?raw";

import type { DisclosureHeadingLevel } from "./Disclosure.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
  built.count = 0;
});

/** Counts how many times the content of a region was built. */
const built = { count: 0 };

const Content: Component = () => {
  built.count += 1;
  return <p>{"Four steps."}</p>;
};

interface HarnessProps {
  readonly initialOpen?: boolean;
  readonly headingLevel?: DisclosureHeadingLevel;
  readonly mountWhenOpen?: boolean;
  readonly onToggle?: (open: boolean) => void;
}

const Harness: Component<HarnessProps> = (props) => {
  const [open, setOpen] = createSignal(props.initialOpen === true);
  return (
    <Disclosure
      label="How it works"
      regionId="steps"
      open={open()}
      headingLevel={props.headingLevel}
      mountWhenOpen={props.mountWhenOpen}
      onToggle={(next) => {
        setOpen(next);
        props.onToggle?.(next);
      }}
    >
      <Content />
    </Disclosure>
  );
};

describe("LK-07 Disclosure", () => {
  it("LK-07 draws the toggle as a button with aria-expanded and aria-controls", () => {
    render(() => <Harness />);
    const toggle = screen.getByRole("button", { name: "How it works" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("steps");
    expect(document.getElementById("steps")).toBeTruthy();
  });

  it("LK-07 does not mount the content while it is closed", () => {
    render(() => <Harness />);
    expect(screen.queryByText("Four steps.")).toBeNull();
    expect(built.count).toBe(0);
    expect(document.getElementById("steps")?.hasAttribute("hidden")).toBe(true);
  });

  it("LK-07 mounts the content when it opens and removes it again when it closes", () => {
    const onToggle = vi.fn();
    render(() => <Harness onToggle={onToggle} />);
    const toggle = screen.getByRole("button", { name: "How it works" });
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenLastCalledWith(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Four steps.")).toBeTruthy();
    expect(document.getElementById("steps")?.hasAttribute("hidden")).toBe(false);
    expect(built.count).toBe(1);
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText("Four steps.")).toBeNull();
  });

  it("LK-07 keeps the focus on the toggle when it opens and does not scroll", () => {
    const scroll = vi.fn();
    Reflect.set(Element.prototype, "scrollIntoView", scroll);
    try {
      render(() => <Harness />);
      const toggle = screen.getByRole("button", { name: "How it works" });
      toggle.focus();
      fireEvent.click(toggle);
      expect(document.activeElement).toBe(toggle);
      expect(scroll).not.toHaveBeenCalled();
    } finally {
      // jsdom has no scrollIntoView: remove the spy so that no other test sees it.
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    }
  });

  it("LK-07 shows the content at once when the page starts it open", () => {
    render(() => <Harness initialOpen />);
    expect(screen.getByText("Four steps.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "How it works" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("LK-07 keeps the content mounted but hidden with mountWhenOpen false", () => {
    render(() => <Harness mountWhenOpen={false} />);
    expect(built.count).toBe(1);
    expect(document.getElementById("steps")?.hasAttribute("hidden")).toBe(true);
    expect(screen.getByText("Four steps.", { ignore: "none" })).toBeTruthy();
  });

  it("LK-07 turns the chevron when it is open and hides it from assistive technology", () => {
    render(() => <Harness />);
    const toggle = screen.getByRole("button", { name: "How it works" });
    const chevron = (): SVGElement | null => toggle.querySelector("svg");
    expect(chevron()?.getAttribute("aria-hidden")).toBe("true");
    expect(chevron()?.getAttribute("data-icon")).toBe("chevron-down");
    expect(chevron()?.getAttribute("class") ?? "").not.toContain("chevronOpen");
    fireEvent.click(toggle);
    expect(chevron()?.getAttribute("class") ?? "").toContain("chevronOpen");
  });

  it("LK-07 may be wrapped in a heading of the level the page chooses, or in none", () => {
    render(() => <Harness headingLevel="h2" />);
    expect(screen.getByRole("heading", { level: 2, name: "How it works" })).toBeTruthy();
    cleanup();
    render(() => <Harness headingLevel="h3" />);
    expect(screen.getByRole("heading", { level: 3, name: "How it works" })).toBeTruthy();
    cleanup();
    render(() => <Harness />);
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("LL-12 lets a page put the toggle and the region apart, the toggle still naming the region", () => {
    const Apart: Component = () => {
      const [open, setOpen] = createSignal(false);
      return (
        <div>
          <section data-testid="screen">
            <DisclosureToggle
              label="How it works"
              regionId="steps"
              open={open()}
              headingLevel="h2"
              onToggle={setOpen}
            />
          </section>
          <section data-testid="below">
            <DisclosureRegion regionId="steps" open={open()}>
              <Content />
            </DisclosureRegion>
          </section>
        </div>
      );
    };
    render(() => <Apart />);
    const toggle = screen.getByRole("button", { name: "How it works" });
    const below = screen.getByTestId("below");
    expect(below.contains(toggle)).toBe(false);
    expect(toggle.getAttribute("aria-controls")).toBe("steps");
    expect(below.querySelector("#steps")?.hasAttribute("hidden")).toBe(true);
    expect(built.count).toBe(0);
    fireEvent.click(toggle);
    expect(below.querySelector("#steps")?.textContent).toBe("Four steps.");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("SX-34 Disclosure card and row", () => {
  it("SX-34 draws the card toggle as a button with the label, the muted count and a chevron, inside a heading", () => {
    render(() => (
      <Disclosure
        variant="card"
        headingLevel="h3"
        label="Cardiac arrest"
        meta="2 scenarios"
        regionId="card"
        open={false}
        onToggle={vi.fn()}
      >
        <Content />
      </Disclosure>
    ));
    const toggle = screen.getByRole("button", { name: /^Cardiac arrest.*2 scenarios$/u });
    expect(toggle.closest("h3")).not.toBeNull();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("card");
    expect(toggle.querySelector("svg[data-icon='chevron-down']")).not.toBeNull();
    expect(toggle.parentElement?.parentElement?.className).toContain("card");
    expect(built.count).toBe(0);
  });

  it("SX-34 shows a leading icon and a muted line under the label of a card, and opens it", () => {
    const onToggle = vi.fn();
    render(() => (
      <Disclosure
        variant="card"
        label="Locked"
        description="Reason"
        leadingIcon={<svg data-testid="lead" />}
        regionId="locked"
        open
        onToggle={onToggle}
      >
        <Content />
      </Disclosure>
    ));
    const toggle = screen.getByRole("button", { name: /^Locked.*Reason$/u });
    expect(
      toggle.querySelector("[data-testid='lead']")?.parentElement?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(screen.getByText("Four steps.")).toBeTruthy();
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it("SX-64 keeps the line breaks of a description only with descriptionLines, and the CSS says pre-line for it alone", () => {
    render(() => (
      <div>
        <Disclosure
          variant="card"
          label="Plain"
          description={"One\nTwo"}
          regionId="plain"
          open={false}
          onToggle={vi.fn()}
        >
          <Content />
        </Disclosure>
        <Disclosure
          variant="card"
          label="Lines"
          description={"One\nTwo"}
          descriptionLines
          regionId="lines"
          open={false}
          onToggle={vi.fn()}
        >
          <Content />
        </Disclosure>
      </div>
    ));
    const plain = screen.getByRole("button", { name: /^Plain/u });
    const lines = screen.getByRole("button", { name: /^Lines/u });
    expect(lines.querySelector("[class*='descriptionLines']")).not.toBeNull();
    expect(plain.querySelector("[class*='descriptionLines']")).toBeNull();
    expect(declarationsOf(STYLES, ".descriptionLines").get("white-space")).toBe("pre-line");
    expect(declarationsOf(STYLES, ".description").get("white-space")).toBeUndefined();
  });

  it("SX-34 draws the row toggle between two hairlines with an underlined label and a muted line", () => {
    render(() => (
      <Disclosure
        variant="row"
        label="Course · 8 phases"
        description="Starts with VF"
        regionId="row"
        open={false}
        onToggle={vi.fn()}
      >
        <Content />
      </Disclosure>
    ));
    expect(
      screen.getByRole("button", { name: /^Course · 8 phases.*Starts with VF$/u }),
    ).toBeTruthy();
    const row = declarationsOf(STYLES, ".rowToggle");
    expect(row.get("border-block")).toBe("var(--border-width) solid var(--color-hairline)");
    expect(row.get("min-height")).toBe("3.5rem");
    expect(declarationsOf(STYLES, ".rowLabel").get("text-decoration")).toBe("underline");
  });

  it("SX-34 keeps the link variant as it was when no variant is given", () => {
    render(() => <Harness />);
    expect(screen.getByRole("button", { name: "How it works" }).className).toContain("link");
  });
});

describe("SX-79 Disclosure section", () => {
  it("SX-79 draws the section toggle as a button inside the heading of its level, with the heading id, aria-expanded and aria-controls", () => {
    render(() => (
      <Disclosure
        variant="section"
        headingLevel="h2"
        headingId="advanced-heading"
        label="Advanced"
        regionId="advanced-region"
        open={false}
        onToggle={vi.fn()}
      >
        <p>{"Profiles."}</p>
      </Disclosure>
    ));
    const heading = screen.getByRole("heading", { level: 2, name: "Advanced" });
    expect(heading.id).toBe("advanced-heading");
    const toggle = within(heading).getByRole("button", { name: "Advanced" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-controls")).toBe("advanced-region");
    expect(toggle.className).toContain("sectionToggle");
    expect(toggle.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("SX-79 does not mount the content of a folded section, shows it when open and reports the next state on a click", () => {
    const onToggle = vi.fn();
    const { unmount } = render(() => (
      <Disclosure variant="section" label="Advanced" regionId="r" open={false} onToggle={onToggle}>
        <Content />
      </Disclosure>
    ));
    expect(built.count).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(onToggle).toHaveBeenCalledWith(true);
    unmount();
    render(() => (
      <Disclosure variant="section" label="Advanced" regionId="r" open onToggle={onToggle}>
        <Content />
      </Disclosure>
    ));
    expect(screen.getByText("Four steps.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(onToggle).toHaveBeenLastCalledWith(false);
  });

  it("SX-79 sets the toggle at least 56 px high, bold, 17 px (18 px from --split), left label and right chevron, with no frame", () => {
    const toggle = declarationsOf(STYLES, ".sectionToggle");
    expect(toggle.get("min-height")).toBe("3.5rem");
    expect(toggle.get("width")).toBe("100%");
    expect(toggle.get("border")).toBe("0");
    expect(toggle.get("display")).toBe("flex");
    const toggles = parseRules(STYLES).filter((rule) => rule.selector === ".sectionToggle");
    expect(toggles[0]?.declarations.get("font-size")).toBe("1.0625rem");
    expect(toggles[0]?.declarations.get("font-weight")).toBe("700");
    expect(toggles[1]?.declarations.get("font-size")).toBe("var(--font-size-heading)");
    expect(declarationsOf(STYLES, ".text").get("flex")).toBe("1");
  });
});
