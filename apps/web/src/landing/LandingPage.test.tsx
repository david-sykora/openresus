import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { mountLandingPage } from "./landing.test-support.js";
import PAGE_CSS from "./LandingPage.module.css?raw";
import { installPictureFakes } from "./picture.test-support.js";
import { MOUNT_IDLE_TIMEOUT_MS } from "./steps-section.js";

beforeEach(() => {
  installPictureFakes();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The name of a control as the test lists it: the id of a field, otherwise the label or the text. */
function nameOf(element: HTMLElement): string {
  if (element.matches("input, select")) {
    return element.id;
  }
  return element.getAttribute("aria-label") ?? element.textContent;
}

/** The controls of the page that are not hidden, in document order. */
function controlNames(): readonly string[] {
  return [...document.querySelectorAll<HTMLElement>("button, input, select, a[href]")]
    .filter((element) => element.closest("[hidden]") === null)
    .map(nameOf);
}

describe("LL-01 header and headline", () => {
  it("LL-01 has exactly one h1 with the new headline, and the name in the header is not a heading", () => {
    mountLandingPage();
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      "Acute care training on any screen",
    ]);
    expect(within(screen.getByRole("banner")).queryByRole("heading")).toBeNull();
  });

  it("LL-16 shows the Czech headline", () => {
    mountLandingPage({ locale: "cs" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Trénink akutních stavů na jakékoli obrazovce",
    );
  });
});

describe("LL-02 order of the first screen", () => {
  it("LL-02 LL-54 lists language, theme, code field, Connect, New training, How it works, About, the repository link, Instagram and Facebook in this order", () => {
    mountLandingPage();
    expect(controlNames()).toEqual([
      "language",
      "Switch to light mode",
      "landing-code",
      "Connect",
      "New training",
      "How it works",
      "About",
      "Open source · GPL-3.0",
      "Instagram",
      "Facebook",
    ]);
  });

  it("LL-02 puts the code group above New training, the disclaimer under it and the bottom row last", () => {
    mountLandingPage();
    const code = screen.getByLabelText("Training code");
    const create = screen.getByRole("button", { name: "New training" });
    const disclaimer = screen.getByText(/^OpenResus is a tool for training in acute care/u);
    const toggle = screen.getByRole("button", { name: "How it works" });
    const open = (first: Node, second: Node): boolean =>
      (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    expect(open(code, create)).toBe(true);
    expect(open(create, disclaimer)).toBe(true);
    expect(open(disclaimer, toggle)).toBe(true);
    expect(screen.getByLabelText("Training code").closest("main")).not.toBeNull();
  });

  it("LL-11 shows the disclaimer on the first screen once, in the muted text of the create group", () => {
    mountLandingPage();
    expect(
      screen.getAllByText(
        "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
      ),
    ).toHaveLength(1);
  });

  it("LL-02 LL-54 has no headings of separate sections for creating and joining and has three links: the repository, Instagram and Facebook", () => {
    mountLandingPage();
    expect(screen.queryByRole("heading", { name: "Connect a device" })).toBeNull();
    expect(screen.queryByText(/Enter the six-character code/u)).toBeNull();
    expect(screen.queryByText(/Start a training and open/u)).toBeNull();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "https://github.com/david-sykora/openresus",
      "https://www.instagram.com/openresus.training/",
      "https://www.facebook.com/profile.php?id=61586988248593",
    ]);
  });
});

describe("LL-42 LL-43 LL-44 How it works on the page", () => {
  /** The scroll calls of the page, newest last. */
  const scrolled = vi.fn<(options?: ScrollIntoViewOptions) => void>();

  beforeEach(() => {
    scrolled.mockClear();
    Element.prototype.scrollIntoView = scrolled;
  });

  it("LL-42 LL-12 mounts the section after the first screen once the browser is idle, and not before", async () => {
    vi.useFakeTimers();
    try {
      mountLandingPage();
      const region = document.getElementById("landing-steps-region");
      expect(region?.children).toHaveLength(0);
      expect(document.querySelector("ol")).toBeNull();
      await vi.advanceTimersByTimeAsync(MOUNT_IDLE_TIMEOUT_MS);
      expect(region?.querySelectorAll("ol > li")).toHaveLength(4);
      expect(region?.firstElementChild?.tagName).toBe("SECTION");
    } finally {
      vi.useRealTimers();
    }
  });

  it("LL-42 puts the section under the first screen, outside it, with the control on the first screen", () => {
    mountLandingPage();
    const control = screen.getByRole("button", { name: "How it works" });
    fireEvent.click(control);
    const region = document.getElementById("landing-steps-region");
    const first = document.querySelector("main > div");
    expect(first?.contains(control)).toBe(true);
    expect(first?.contains(region)).toBe(false);
    expect(first?.nextElementSibling).toBe(region);
  });

  it("LL-42 is on the page for good: pressing the control twice builds it once and nothing closes it", () => {
    mountLandingPage();
    const control = screen.getByRole("button", { name: "How it works" });
    fireEvent.click(control);
    const region = document.getElementById("landing-steps-region");
    fireEvent.click(control);
    expect(document.getElementById("landing-steps-region")).toBe(region);
    expect(document.querySelectorAll("ol")).toHaveLength(1);
    expect(control.hasAttribute("aria-expanded")).toBe(false);
  });

  it.each([
    ["a wheel turn", (): boolean => fireEvent.wheel(window, { deltaY: 100 })],
    ["a touch move", (): boolean => fireEvent.touchMove(window)],
    ["PageDown", (): boolean => fireEvent.keyDown(window, { key: "PageDown" })],
    ["the space bar", (): boolean => fireEvent.keyDown(window, { key: " " })],
    ["End", (): boolean => fireEvent.keyDown(window, { key: "End" })],
    [
      "a scroll of the page container (the scroll bar)",
      (): boolean => fireEvent.scroll(document.querySelector("main")?.parentElement ?? window),
    ],
  ])("LL-42 LL-44 %s on the first screen mounts the section at once", (_name, act) => {
    mountLandingPage();
    expect(document.querySelector("ol")).toBeNull();
    act();
    expect(document.querySelectorAll("ol > li")).toHaveLength(4);
  });

  it("LL-44 typing a letter or pressing Tab does not mount the section", () => {
    mountLandingPage();
    fireEvent.keyDown(window, { key: "a" });
    fireEvent.keyDown(window, { key: "Tab" });
    expect(document.querySelector("ol")).toBeNull();
  });

  it("LL-44 builds no picture and requests none while the section is mounted but below the first screen", () => {
    mountLandingPage();
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    const pictures = [...document.querySelectorAll("img")];
    expect(pictures.length).toBeGreaterThan(0);
    for (const picture of pictures) {
      expect(picture.getAttribute("src")).toBeNull();
      expect(picture.getAttribute("srcset")).toBeNull();
    }
  });

  it("LL-43 the control scrolls smoothly to the section and moves the focus to its heading without scrolling again", () => {
    mountLandingPage();
    const control = screen.getByRole("button", { name: "How it works" });
    control.focus();
    fireEvent.click(control);
    const region = document.getElementById("landing-steps-region");
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(scrolled).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    expect(scrolled.mock.contexts[0]).toBe(region);
    const heading = screen.getByRole("heading", { level: 2, name: "How it works" });
    expect(document.activeElement).toBe(heading);
    expect(region?.querySelector("section")?.getAttribute("aria-labelledby")).toBe(heading.id);
  });

  it("LL-43 with reduced motion the control jumps to the section", () => {
    mountLandingPage({ reducedMotion: true });
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    expect(scrolled).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });

  it("LL-43 the control changes no address", () => {
    mountLandingPage();
    const before = window.location.href;
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    expect(window.location.href).toBe(before);
  });

  it("LL-12 ends the section with the licence sentence and the disclaimer, and shows the intro that left the first screen", () => {
    mountLandingPage();
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    const region = document.getElementById("landing-steps-region");
    const texts = [...(region?.querySelectorAll("p") ?? [])].map((line) => line.textContent);
    expect(texts[0]).toMatch(/^Run a training on this device/u);
    expect(texts.slice(-2)).toEqual([
      "OpenResus is open source under GPL-3.0-only.",
      "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
    ]);
  });

  it("LL-44 keeps the hairline of the section under the first screen from the start, so a scroll bar never appears later and narrows the first screen", () => {
    mountLandingPage();
    const region = document.getElementById("landing-steps-region");
    expect(region?.className).toContain("opened");
    expect(region?.previousElementSibling?.className).toContain("frame");
    expect(declarationsOf(PAGE_CSS, ".opened").get("border-block-start")).toBe(
      "var(--border-width) solid var(--color-hairline)",
    );
    expect(declarationsOf(PAGE_CSS, ".page").get("scrollbar-gutter")).toBeUndefined();
  });
});

describe("LL-13 About dialog", () => {
  it("LL-13 opens About from the bottom row and returns the focus to it on close", async () => {
    mountLandingPage();
    const about = screen.getByRole("button", { name: "About" });
    about.focus();
    fireEvent.click(about);
    const dialog = await screen.findByRole("dialog", { name: "About" });
    expect(within(dialog).getByText("OpenResus")).toBeTruthy();
    expect(within(dialog).getByText("OpenResus is open source under GPL-3.0-only.")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(about);
  });

  it("LL-13 makes the header inert while About is open, and the page is live again when it closes", async () => {
    mountLandingPage();
    fireEvent.click(screen.getByRole("button", { name: "About" }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("banner").hasAttribute("inert")).toBe(true);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.getByRole("banner").hasAttribute("inert")).toBe(false);
  });
});
