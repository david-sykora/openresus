import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { parseRules } from "../styles/css-rules.test-support.js";
import { LandingBottomRow } from "./LandingBottomRow.js";
import STYLES from "./LandingBottomRow.module.css?raw";

afterEach(() => {
  cleanup();
});

const INSTAGRAM = "https://www.instagram.com/openresus.training/";
const FACEBOOK = "https://www.facebook.com/profile.php?id=61586988248593";

/** Renders the row with the two social addresses empty, unless the test gives them (the LL-14 tests look at the repository line alone). */
function renderRow(
  repositoryUrl: string,
  onAbout = vi.fn(),
  onSteps = vi.fn(),
  instagramUrl = "",
  facebookUrl = "",
): void {
  render(() => (
    <LandingBottomRow
      onSteps={onSteps}
      onAbout={onAbout}
      repositoryUrl={repositoryUrl}
      instagramUrl={instagramUrl}
      facebookUrl={facebookUrl}
    />
  ));
}

describe("LL-14 open source line", () => {
  it("LL-14 is plain text in the muted colour while the repository address is empty", () => {
    renderRow("");
    const line = screen.getByText("Open source · GPL-3.0", { exact: true });
    expect(line.tagName).toBe("P");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("LL-14 becomes a link to the address in a new tab once it is set", () => {
    renderRow("https://example.org/code");
    const link = screen.getByRole("link", { name: "Open source · GPL-3.0" });
    expect(link.getAttribute("href")).toBe("https://example.org/code");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("LL-14 follows About in the reading order, whatever the layout draws first", () => {
    renderRow("https://example.org/code");
    const about = screen.getByRole("button", { name: "About" });
    const link = screen.getByRole("link");
    expect(about.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("LL-14 links to the committed repository address by default", () => {
    render(() => <LandingBottomRow onSteps={vi.fn()} onAbout={vi.fn()} />);
    const link = screen.getByRole("link", { name: "Open source · GPL-3.0" });
    expect(link.getAttribute("href")).toBe("https://github.com/david-sykora/openresus");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("LL-13 LL-43 reports a press on About and on the control that scrolls to the section", () => {
    const onAbout = vi.fn();
    const onSteps = vi.fn();
    renderRow("", onAbout, onSteps);
    fireEvent.click(screen.getByRole("button", { name: "About" }));
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    expect(onAbout).toHaveBeenCalledTimes(1);
    expect(onSteps).toHaveBeenCalledTimes(2);
  });

  it("LL-43 keeps the text, the underlined link button and a chevron that points down, and is no disclosure and no heading", () => {
    renderRow("");
    const control = screen.getByRole("button", { name: "How it works" });
    expect(control.hasAttribute("aria-expanded")).toBe(false);
    expect(control.hasAttribute("aria-controls")).toBe(false);
    expect(control.className).toContain("link");
    const chevron = control.querySelector("svg[data-icon='chevron-down']");
    expect(chevron).not.toBeNull();
    expect(chevron?.closest("[aria-hidden='true']")).not.toBeNull();
    expect(control.closest("h1,h2,h3")).toBeNull();
  });
});

/** The declarations of every rule of the module with the selector `selector`, in file order: the phone rule first, then the one from `--split`. */
function rulesOf(selector: string): readonly ReadonlyMap<string, string>[] {
  return parseRules(STYLES)
    .filter((rule) => rule.selector === selector)
    .map((rule) => rule.declarations);
}

/** The tokens of a `grid-template-areas` value, row by row, for example `["how social about", "source source source"]`. */
function areaRows(value: string | undefined): readonly string[] {
  return [...(value ?? "").matchAll(/"([^"]*)"/gu)].map((match) => match[1] ?? "");
}

describe("LL-52..LL-54 the social text links", () => {
  it("LL-52 draws two text links to the addresses of ui/repository-link.ts by default, in a new tab, named by their visible text", () => {
    render(() => <LandingBottomRow onSteps={vi.fn()} onAbout={vi.fn()} />);
    const instagram = screen.getByRole("link", { name: "Instagram" });
    const facebook = screen.getByRole("link", { name: "Facebook" });
    expect(instagram.getAttribute("href")).toBe(INSTAGRAM);
    expect(facebook.getAttribute("href")).toBe(FACEBOOK);
    for (const link of [instagram, facebook]) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });

  it("LL-52 the visible text is the accessible name: no glyph, no image and no separate label", () => {
    renderRow("", vi.fn(), vi.fn(), INSTAGRAM, FACEBOOK);
    const instagram = screen.getByRole("link", { name: "Instagram" });
    const facebook = screen.getByRole("link", { name: "Facebook" });
    expect(instagram.textContent).toBe("Instagram");
    expect(facebook.textContent).toBe("Facebook");
    for (const link of [instagram, facebook]) {
      expect(link.hasAttribute("aria-label")).toBe(false);
      expect(link.querySelector("svg")).toBeNull();
      expect(link.querySelector("img")).toBeNull();
    }
    expect(
      document.querySelector("svg[data-icon='instagram'], svg[data-icon='facebook']"),
    ).toBeNull();
  });

  it("LL-52 a link whose address is empty is not drawn and the other stays", () => {
    renderRow("", vi.fn(), vi.fn(), "", FACEBOOK);
    expect(screen.queryByRole("link", { name: "Instagram" })).toBeNull();
    expect(screen.getByRole("link", { name: "Facebook" })).not.toBeNull();
    cleanup();
    renderRow("", vi.fn(), vi.fn(), INSTAGRAM, "");
    expect(screen.getByRole("link", { name: "Instagram" })).not.toBeNull();
    expect(screen.queryByRole("link", { name: "Facebook" })).toBeNull();
  });

  it("LL-52 LL-53 with both addresses empty no pair is drawn and the row uses the grid without the social column, so no gap is left", () => {
    renderRow("https://example.org/code");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    const row = document.querySelector("[class*='bottom']");
    expect(row?.className).toContain("withoutSocial");
    expect(areaRows(rulesOf(".bottom.withoutSocial")[0]?.get("grid-template-areas"))).toEqual([
      "how about",
      "source source",
    ]);
    expect(areaRows(rulesOf(".bottom.withoutSocial")[1]?.get("grid-template-areas"))).toEqual([
      "how . source about",
    ]);
    // The gaps of the row without social links: 8 px on a phone, 24 px from the split.
    expect(rulesOf(".bottom.withoutSocial")[0]?.get("column-gap")).toBe("var(--app-space-2)");
    expect(rulesOf(".bottom.withoutSocial")[1]?.get("column-gap")).toBe("1.5rem");
  });

  it("LL-54 the DOM order is How it works, About, the open-source line, Instagram, Facebook, and the page has three links", () => {
    renderRow("https://example.org/code", vi.fn(), vi.fn(), INSTAGRAM, FACEBOOK);
    const ordered = [
      screen.getByRole("button", { name: "How it works" }),
      screen.getByRole("button", { name: "About" }),
      screen.getByRole("link", { name: "Open source · GPL-3.0" }),
      screen.getByRole("link", { name: "Instagram" }),
      screen.getByRole("link", { name: "Facebook" }),
    ];
    for (const [index, element] of ordered.entries()) {
      const next = ordered[index + 1];
      if (next !== undefined) {
        expect(
          element.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
    }
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("LL-53 on a phone the first row is the toggle and About, the second row the two links and the open-source line 16 px apart", () => {
    const phone = rulesOf(".bottom")[0];
    expect(areaRows(phone?.get("grid-template-areas"))).toEqual([
      "how how about",
      "social source source",
    ]);
    expect(phone?.get("grid-template-columns")).toBe("auto minmax(0, 1fr) auto");
    expect(phone?.get("column-gap")).toBe("var(--app-space-4)");
    expect(rulesOf(".social")[0]?.get("gap")).toBe("var(--app-space-4)");
    expect(rulesOf(".how")[0]?.get("min-width")).toBe("0");
    expect(rulesOf(".how > button")[0]?.get("text-align")).toBe("start");
    expect(rulesOf(".social")[0]?.get("flex-shrink")).toBe("0");
    expect(rulesOf(".socialLink")[0]?.get("flex-shrink")).toBe("0");
  });

  it("LL-53 from the split the bar reads the toggle, free space, the line, the two links and About, with the column gap of 24 px and a 72 px bar", () => {
    const split = rulesOf(".bottom")[1];
    expect(areaRows(split?.get("grid-template-areas"))).toEqual(["how . source social about"]);
    expect(split?.get("grid-template-columns")).toBe("auto minmax(0, 1fr) auto auto auto");
    expect(split?.get("column-gap")).toBe("1.5rem");
    expect(split?.get("height")).toBe("4.5rem");
    expect(rulesOf(".social")[1]?.get("gap")).toBe("1.5rem");
    expect(STYLES).toMatch(/@media \(--split\)/u);
  });

  it("LL-52 each link looks like About: ink text, underlined, at least 44 px high, no frame and no fill, the size of the open-source line on a phone, and the focus ring of the line", () => {
    const link = rulesOf(".socialLink")[0];
    expect(link?.get("min-height")).toBe("var(--target-min)");
    expect(link?.get("color")).toBe("var(--color-ink)");
    expect(link?.get("text-decoration")).toBe("underline");
    expect(link?.get("font-size")).toBe(rulesOf(".sourceLink")[0]?.get("font-size"));
    expect(link?.has("border")).toBe(false);
    expect(link?.has("background")).toBe(false);
    expect(rulesOf(".socialLink")[1]?.get("font-size")).toBe("0.9375rem");
    expect(rulesOf(".socialLink:focus-visible")[0]).toEqual(
      rulesOf(".sourceLink:focus-visible")[0],
    );
  });
});
