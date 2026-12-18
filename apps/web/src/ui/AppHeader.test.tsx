import { cleanup, render, screen } from "@solidjs/testing-library";
import { onCleanup } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { AppHeader } from "./AppHeader.js";
import HEADER from "./AppHeader.module.css?raw";
import { Button } from "./Button.js";
import { StatusBadge } from "./StatusBadge.js";

import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

describe("AppHeader", () => {
  it("LS-01 shows the logo tile and the app name in a banner", () => {
    const { container } = render(() => <AppHeader width="full" />);
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByText("OpenResus")).toBeTruthy();
    const logo = container.querySelector("svg[data-icon='logo']");
    expect(logo?.getAttribute("aria-hidden")).toBe("true");
  });

  it("LS-01 puts the leading slot before the logo and the trailing slot at the end", () => {
    const { container } = render(() => (
      <AppHeader
        width="column"
        leading={<Button variant="secondary" label="Back" />}
        trailing={<Button variant="secondary" label="More" />}
      />
    ));
    const order = [...container.querySelectorAll("button, svg")].map((element) =>
      element.tagName === "svg" ? "logo" : element.textContent,
    );
    expect(order).toEqual(["Back", "logo", "More"]);
  });

  it("LS-01 draws the page title as the only level 1 heading", () => {
    render(() => <AppHeader width="column" title="Training setup" />);
    expect(screen.getByRole("heading", { level: 1, name: "Training setup" })).toBeTruthy();
  });

  it("LS-01 shows the free context after the app name", () => {
    render(() => (
      <AppHeader width="full" context={<Button variant="quiet" label="Sinus rhythm" />} />
    ));
    expect(screen.getByRole("button", { name: "Sinus rhythm" })).toBeTruthy();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("LS-01 shows the session code pill with its own accessible name, and no pill without a code", () => {
    render(() => <AppHeader width="full" code="K7M3QX" codeLabel="Training code K7M3QX" />);
    expect(screen.getByLabelText("Training code K7M3QX").textContent).toBe("K7M3QX");
    cleanup();
    render(() => <AppHeader width="full" />);
    expect(screen.queryByText("K7M3QX")).toBeNull();
  });

  it("AN-09 LS-01 marks the session code of the header for a recording", () => {
    render(() => <AppHeader width="full" code="K7M3QX" codeLabel="Training code K7M3QX" />);
    expect(screen.getByText("K7M3QX").hasAttribute("data-analytics-mask")).toBe(true);
  });

  it("LS-01 keeps the order status, code, wide controls, controls of every width", () => {
    const { container } = render(() => (
      <AppHeader
        width="full"
        status={<StatusBadge tone="ok" label="Pacing" />}
        code="K7M3QX"
        trailingWide={<Button variant="secondary" label="Theme" />}
        trailing={<Button variant="secondary" label="More" />}
      />
    ));
    const end = container.querySelector("header > div > div:last-child");
    expect([...(end?.children ?? [])].map((child) => child.textContent)).toEqual([
      "Pacing",
      "K7M3QX",
      "Theme",
      "More",
    ]);
  });

  it("LS-01 marks the header inert under a dialog and names its region", () => {
    render(() => <AppHeader width="page" />);
    const header = screen.getByRole("banner");
    expect(header.hasAttribute("data-modal-inert")).toBe(true);
    expect(header.getAttribute("data-region")).toBe("header");
  });

  it("LS-01 is --header-height high, its own container, and hides the name, the code and the wide controls below 700 px", () => {
    const header = declarationsOf(HEADER, ".header");
    expect(header.get("height")).toBe("var(--header-height)");
    expect(header.get("container-type")).toBe("inline-size");
    expect(declarationsOf(HEADER, ".name").get("display")).toBe("none");
    expect(declarationsOf(HEADER, ".code").get("display")).toBe("none");
    expect(declarationsOf(HEADER, ".wide").get("display")).toBe("none");
    expect(HEADER).toContain("@container (min-width: 700px)");
  });

  it("LS-01 hides the logo tile below 700 px in a header with a leading slot and keeps it without one", () => {
    const { container } = render(() => (
      <AppHeader width="column" leading={<Button variant="secondary" label="Back" />} />
    ));
    const hiddenTile = container.querySelector("svg[data-icon='logo']")?.parentElement;
    expect(hiddenTile?.className).toContain("logoHidden");
    cleanup();
    const plain = render(() => <AppHeader width="full" />);
    const tile = plain.container.querySelector("svg[data-icon='logo']")?.parentElement;
    expect(tile?.className).not.toContain("logoHidden");
    expect(tile?.className).toContain("logo");
    expect(declarationsOf(HEADER, ".logoHidden").get("display")).toBe("none");
    expect(HEADER).toMatch(/@container \(min-width: 700px\) \{[^@]*\.logoHidden/u);
  });

  it("LS-01 builds the leading slot once, although the logo tile depends on it", () => {
    let created = 0;
    let disposed = 0;
    const Counted: Component = () => {
      created += 1;
      onCleanup(() => {
        disposed += 1;
      });
      return <Button variant="secondary" label="Back" />;
    };

    const { unmount } = render(() => <AppHeader width="column" leading={<Counted />} />);

    expect(created).toBe(1);
    expect(screen.getAllByRole("button", { name: "Back" })).toHaveLength(1);
    unmount();
    expect(disposed).toBe(1);
  });

  it("LS-01 lets a long title wrap to two lines instead of cutting it off", () => {
    const title = declarationsOf(HEADER, ".title");
    expect(title.get("white-space")).toBe("normal");
    expect(title.get("max-height")).toBe("2.5em");
    expect(title.get("line-height")).toBe("1.25");
    expect(title.has("text-overflow")).toBe(false);
    expect(title.get("min-width")).toBe("min-content");
    expect(title.has("overflow-wrap")).toBe(false);
  });

  it("LS-01 limits the content to the page or the column width, and not at all for the run screen", () => {
    expect(declarationsOf(HEADER, ".page").get("max-width")).toBe("75rem");
    expect(declarationsOf(HEADER, ".column").get("max-width")).toBe("51.25rem");
    expect(declarationsOf(HEADER, ".inner").has("max-width")).toBe(false);
  });
});

describe("LK-05 plain AppHeader", () => {
  it("LL-41 LK-05 shows the logo tile before the name as text, the tile as decoration and the name not a heading", () => {
    const { container } = render(() => <AppHeader width="full" variant="plain" />);
    expect(screen.getByRole("banner")).toBeTruthy();
    const name = screen.getByText("OpenResus");
    expect(name.className).toContain("plainName");
    const logo = container.querySelector("svg[data-icon='logo']");
    expect(logo?.getAttribute("aria-hidden")).toBe("true");
    const tile = logo?.parentElement;
    expect(tile?.nextElementSibling).toBe(name);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("LL-41 the tile of the plain header is shown at every width: it is never hidden below 700 px", () => {
    const { container } = render(() => <AppHeader width="full" variant="plain" />);
    const tile = container.querySelector("svg[data-icon='logo']")?.parentElement;
    expect(tile?.className).toContain("logo");
    expect(tile?.className).not.toContain("logoHidden");
    expect(declarationsOf(HEADER, ".logo").get("width")).toBe("var(--control-md)");
    expect(declarationsOf(HEADER, ".plain .logo").get("width")).toBe("2rem");
    expect(declarationsOf(HEADER, ".plain .logo").get("height")).toBe("2rem");
    expect(declarationsOf(HEADER, ".plain .inner").get("gap")).toBe("var(--app-space-2)");
    expect(declarationsOf(HEADER, ".header").get("height")).toBe("var(--header-height)");
  });

  it("SX-54 makes the tile and the name one link with the given name, the tile still decoration, at least 44 px high with the 3 px ring", () => {
    const { container } = render(() => (
      <AppHeader
        width="full"
        variant="plain"
        home={{ href: "/", label: "OpenResus – home" }}
        trailing={<Button variant="secondary" label="More" />}
      />
    ));
    const link = screen.getByRole("link", { name: "OpenResus – home" });
    expect(link.getAttribute("href")).toBe("/");
    expect(link.contains(screen.getByText("OpenResus"))).toBe(true);
    expect(link.querySelector("svg[data-icon='logo']")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(declarationsOf(HEADER, ".home").get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(HEADER, ".home:focus-visible").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
  });

  it("SX-54 leaves the name as text without a home link: the landing page and the picker are not changed", () => {
    const { container } = render(() => <AppHeader width="full" variant="plain" />);
    expect(container.querySelector("a")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("LK-05 shows the trailing slot and draws none of the other slots", () => {
    const { container } = render(() => (
      <AppHeader
        width="full"
        variant="plain"
        leading={<Button variant="secondary" label="Back" />}
        title="Training setup"
        context={<span>{"Context"}</span>}
        status={<StatusBadge tone="ok" label="Pacing" />}
        code="K7M3QX"
        codeLabel="Training code K7M3QX"
        trailingWide={<Button variant="secondary" label="Wide" />}
        trailing={<Button variant="secondary" label="More" />}
      />
    ));
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    for (const text of ["Back", "Training setup", "Context", "Pacing", "K7M3QX", "Wide"]) {
      expect(screen.queryByText(text), text).toBeNull();
    }
    const order = [...container.querySelectorAll("header > div > *")].map(
      (child) => child.textContent,
    );
    expect(order).toEqual(["", "OpenResus", "More"]);
  });

  it("LK-05 keeps the trailing controls in a wrapper that is not hidden at any width", () => {
    render(() => (
      <AppHeader width="full" variant="plain" trailing={<Button variant="quiet" label="Theme" />} />
    ));
    const end = screen.getByRole("button", { name: "Theme" }).parentElement;
    expect(end?.className).toContain("end");
    expect(end?.className).not.toContain("wide");
    expect(declarationsOf(HEADER, ".end").get("display")).toBe("flex");
  });

  it("LK-05 marks the plain header inert under a dialog like the bar", () => {
    render(() => <AppHeader width="page" variant="plain" />);
    const header = screen.getByRole("banner");
    expect(header.hasAttribute("data-modal-inert")).toBe(true);
    expect(header.getAttribute("data-region")).toBe("header");
  });

  it("LK-05 keeps the default header when the variant is default or missing", () => {
    const { container } = render(() => <AppHeader width="full" variant="default" />);
    expect(container.querySelector("svg[data-icon='logo']")).toBeTruthy();
    cleanup();
    const bare = render(() => <AppHeader width="full" />);
    expect(bare.container.querySelector("svg[data-icon='logo']")).toBeTruthy();
  });

  it("LK-05 draws the plain header 60 px high with no bar background, no hairline and no side padding", () => {
    expect(declarationsOf(HEADER, ".header").get("height")).toBe("var(--header-height)");
    const plain = declarationsOf(HEADER, ".plain");
    expect(plain.get("background-color")).toBe("transparent");
    expect(plain.get("border-bottom")).toBe("0");
    expect(plain.get("color")).toBe("var(--color-ink)");
    expect(declarationsOf(HEADER, ".plain .inner").get("padding")).toBe("0");
    expect(declarationsOf(HEADER, ".header").get("white-space")).toBe("nowrap");
  });

  it("LK-05 draws the name bold at 1.0625 rem and 1.125 rem from --split", () => {
    const name = declarationsOf(HEADER, ".plainName");
    expect(name.get("font-size")).toBe("1.0625rem");
    expect(name.get("font-weight")).toBe("700");
    const split = HEADER.slice(HEADER.indexOf("@media (--split)"));
    expect(split).toMatch(/\.plainName \{\s*font-size: 1\.125rem;/u);
  });
});

/** The body of the container query of the plain header that a box narrower than its content applies. */
const NARROW_RULES = /@container \(max-width: 325\.98px\) \{([^@]*?)\n\}/u;

describe("LS-08 plain AppHeader in a 320 px window", () => {
  it("LS-08 leaves the logo tile out in a box narrower than 326 px and changes nothing else there", () => {
    const body = NARROW_RULES.exec(HEADER)?.[1] ?? "";
    expect(body.replaceAll(/\s+/gu, " ").trim()).toBe(".plain .logo { display: none; }");
    // Only the plain header's own tile: not the bar's tile, which a 700 px container hides by `.logoHidden`.
    expect(body).not.toContain(".logoHidden");
  });

  it("LS-08 applies the narrow rule only below the 326 px that the content needs, which 360 px leaves as 328 px", () => {
    const widths = [...HEADER.matchAll(/@container \((min|max)-width: ([\d.]+)px\)/gu)].map(
      (match) => `${match[1] ?? ""}-${match[2] ?? ""}`,
    );
    expect(widths).toEqual(["min-700", "max-325.98"]);
    const narrow = HEADER.indexOf("@container (max-width: 325.98px)");
    const wide = HEADER.indexOf("@container (min-width: 700px)");
    expect(narrow).toBeGreaterThan(wide);
    // The size of the tile and the gaps of the row, which every wider header keeps, are not touched.
    expect(declarationsOf(HEADER, ".plain .inner").get("gap")).toBe("var(--app-space-2)");
    expect(declarationsOf(HEADER, ".plain .logo").get("width")).toBe("2rem");
  });

  it("LS-08 keeps the home link with its name, the language and theme controls and the 44 px targets when the tile is left out", () => {
    const { container } = render(() => (
      <AppHeader
        width="full"
        variant="plain"
        home={{ href: "/", label: "OpenResus – home" }}
        trailing={
          <>
            <Button variant="secondary" label="Language" />
            <Button variant="quiet" label="Theme" />
          </>
        }
      />
    ));
    expect(screen.getByRole("link", { name: "OpenResus – home" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Language" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Theme" })).toBeTruthy();
    // The tile is decoration inside the link; leaving it out hides nothing that has a name.
    expect(container.querySelector("a svg[data-icon='logo']")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(declarationsOf(HEADER, ".home").get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(HEADER, ".end").get("display")).toBe("flex");
    expect(declarationsOf(HEADER, ".end").has("overflow")).toBe(false);
    expect(declarationsOf(HEADER, ".plainName").get("flex-shrink")).toBe("0");
  });
});

describe("MX-71 run AppHeader", () => {
  it("LL-41 MX-71 the run variant gets no logo tile and leaves out the app name, the title and the code pill and keeps the bar, the hairline and the height", () => {
    const { container } = render(() => (
      <AppHeader
        width="full"
        variant="run"
        title="Training setup"
        code="K7M3QX"
        codeLabel="Training code K7M3QX"
        context={<span>{"Scenario"}</span>}
      />
    ));
    expect(screen.getByRole("banner").getAttribute("data-variant")).toBe("run");
    expect(container.querySelector("svg[data-icon='logo']")).toBeNull();
    for (const text of ["OpenResus", "Training setup", "K7M3QX"]) {
      expect(screen.queryByText(text), text).toBeNull();
    }
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Scenario")).toBeTruthy();
    expect(declarationsOf(HEADER, ".header").get("height")).toBe("var(--header-height)");
    expect(declarationsOf(HEADER, ".header").get("border-bottom")).toBe(
      "var(--border-width) solid var(--color-line)",
    );
  });

  it("MX-71 keeps the order context, status chips, wide controls, controls of every width", () => {
    const { container } = render(() => (
      <AppHeader
        width="full"
        variant="run"
        context={<span>{"Scenario"}</span>}
        status={<StatusBadge tone="ok" label="Pacing" />}
        trailingWide={<Button variant="chip" label="K7M3QX" />}
        trailing={<Button variant="secondary" label="More" />}
      />
    ));
    const inner = container.querySelector("header > div");
    expect([...(inner?.children ?? [])].map((child) => child.textContent)).toEqual([
      "Scenario",
      "PacingK7M3QXMore",
    ]);
    const end = container.querySelector("header > div > div:last-child");
    expect([...(end?.children ?? [])].map((child) => child.textContent)).toEqual([
      "Pacing",
      "K7M3QX",
      "More",
    ]);
    expect(screen.getByRole("button", { name: "K7M3QX" }).parentElement?.className).toContain(
      "wide",
    );
  });

  it("MX-71 shows no wide control without one and marks the variant by an attribute, so the class map does not grow", () => {
    const { container } = render(() => <AppHeader width="full" variant="run" />);
    expect(container.querySelector("header > div > div:last-child")?.children.length).toBe(0);
    expect(HEADER).toContain('.header[data-variant="run"] .inner > :first-child');
    expect(HEADER).not.toMatch(/\.run[A-Z]?\w*\s*\{/u);
    expect(
      declarationsOf(HEADER, '.header[data-variant="run"] .inner > :first-child').get("flex"),
    ).toBe("1 1 0");
    expect(declarationsOf(HEADER, '.header[data-variant="run"] .end').get("flex-shrink")).toBe("1");
    expect(declarationsOf(HEADER, '.header[data-variant="run"] .wide').get("flex-shrink")).toBe(
      "0",
    );
  });
});
