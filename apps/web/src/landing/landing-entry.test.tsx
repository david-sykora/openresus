import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MessageTree, MissingTranslation } from "@openresus/i18n";
import { entryCatalogues } from "@openresus/i18n/entry";

import { mountLandingPage } from "./landing.test-support.js";
import { installPictureFakes } from "./picture.test-support.js";

beforeEach(() => {
  installPictureFakes();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The names of the toggle and of About in each language. */
interface Names {
  readonly steps: string;
  readonly about: string;
  readonly connect: string;
}

const NAMES: ReadonlyMap<string, Names> = new Map([
  ["en", { steps: "How it works", about: "About", connect: "Connect" }],
  ["cs", { steps: "Jak to funguje", about: "O aplikaci", connect: "Připojit" }],
  ["uk", { steps: "Як це працює", about: "Про застосунок", connect: "Підключити" }],
]);

/** Keys that the catalogue must not hold, because the page has no such sections and no footer (LL-16). */
const REMOVED_KEYS: readonly (readonly string[])[] = [
  ["landing", "create", "title"],
  ["landing", "create", "lead"],
  ["landing", "join", "title"],
  ["landing", "join", "lead"],
  ["landing", "footer", "openSource"],
];

/** The entry of a tree under `key`, looked up by comparison so that no key is used as a property name. */
function child(tree: MessageTree, key: string): string | MessageTree | undefined {
  return Object.entries(tree).find(([name]) => name === key)?.[1];
}

/** Whether the catalogue of `locale` holds a text or a group at `path`. */
function holds(locale: string, path: readonly string[]): boolean {
  let node: string | MessageTree | undefined = child(entryCatalogues, locale);
  for (const part of path) {
    if (node === undefined || typeof node === "string") {
      return false;
    }
    node = child(node, part);
  }
  return node !== undefined;
}

describe("landing page on the entry catalogues", () => {
  it.each(["en", "cs", "uk"])(
    "LB-03 LL-16 reports no missing key in %s when the page, the opened section, a join error and the About dialog render",
    async (locale) => {
      const names = NAMES.get(locale);
      if (names === undefined) {
        throw new Error(`No names for ${locale}`);
      }
      const missing: MissingTranslation[] = [];
      mountLandingPage({ locale, onMissing: (event) => missing.push(event) });
      expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: names.steps }));
      expect(screen.getAllByRole("radio").length).toBeGreaterThan(0);
      fireEvent.input(document.getElementById("landing-code") ?? document.body, {
        target: { value: "ab" },
      });
      fireEvent.click(screen.getByRole("button", { name: names.connect }));
      await screen.findByRole("alert");
      fireEvent.click(screen.getByRole("button", { name: names.about }));
      await screen.findByRole("dialog");
      expect(missing).toEqual([]);
    },
  );

  it("LB-03 FD-05 shows the names of the five monitors from the few keys the entry takes from the device catalogues", () => {
    const missing = vi.fn();
    mountLandingPage({ onMissing: missing });
    fireEvent.click(screen.getByRole("button", { name: "How it works" }));
    expect(screen.getByRole("radio", { name: "MonitorL15" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "MonitorC3" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "MonitorB8" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "MonitorD3" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "MonitorG1" })).toBeTruthy();
    expect(missing).not.toHaveBeenCalled();
  });

  it.each(["en", "cs", "uk"])(
    "LL-16 holds no key of the removed headings, leads and footer in %s, and still holds the ones that stay",
    (locale) => {
      for (const path of REMOVED_KEYS) {
        expect(holds(locale, path)).toBe(false);
      }
      for (const path of [
        ["landing", "hero", "lead"],
        ["landing", "hero", "badge"],
        ["landing", "join", "code"],
        ["landing", "about", "licence"],
      ]) {
        expect(holds(locale, path)).toBe(true);
      }
    },
  );
});
