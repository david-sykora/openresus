import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FullCatalogues } from "../i18n/catalogues.test-support.js";
import {
  TEST_NOW_MS,
  removeInsertedScripts,
  startedAnalytics,
  withAnalytics,
} from "../services/analytics/analytics.test-support.js";
import { REPLAY_CONSENT_KEY } from "../services/analytics/consent-store.js";
import { AboutDialog } from "./AboutDialog.js";

afterEach(() => {
  cleanup();
  removeInsertedScripts();
});

/** The lines of the About dialog in their order, as the text of each paragraph. */
function lines(): readonly (string | null)[] {
  return [...document.querySelectorAll("dialog p")].map((line) => line.textContent);
}

describe("LL-13 About dialog", () => {
  it("LL-13 shows the name, the version, the licence sentence, the copyright line and the disclaimer in this order, and no repository link while its address is empty", () => {
    render(() => <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />);
    expect(screen.getByRole("heading", { name: "About" })).toBeTruthy();
    expect(lines()).toEqual([
      "OpenResus",
      "Version 0.0.0",
      "OpenResus is open source under GPL-3.0-only.",
      "Copyright (C) 2026 David Sykora",
      "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
    ]);
    expect(screen.queryByRole("link", { name: "OpenResus on GitHub" })).toBeNull();
  });

  it.each([
    ["en", "Third-party licences"],
    ["cs", "Licence třetích stran"],
    ["uk", "Ліцензії сторонніх компонентів"],
  ])("LL-13 links the licences of the bundled packages in a new tab in %s", (locale, name) => {
    render(() => (
      <FullCatalogues locale={locale}>
        <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
      </FullCatalogues>
    ));
    const link = screen.getByRole("link", { name });
    expect(link.getAttribute("href")).toBe(`${window.location.origin}/THIRD-PARTY-NOTICES.txt`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("LL-13 adds a link to the repository in a new tab when the address is set", () => {
    render(() => (
      <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="https://example.org/code" />
    ));
    const link = screen.getByRole("link", { name: "OpenResus on GitHub" });
    expect(link.getAttribute("href")).toBe("https://example.org/code");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(lines()).toHaveLength(5);
  });

  it("LL-13 LL-40 uses the address of ui/repository-link.ts by default", () => {
    render(() => <AboutDialog open={true} onClose={vi.fn()} />);
    const link = screen.getByRole("link", { name: "OpenResus on GitHub" });
    expect(link.getAttribute("href")).toBe("https://github.com/david-sykora/openresus");
  });

  it.each(["en", "cs", "uk"])("shows the copyright line unchanged in %s", (locale) => {
    render(() => (
      <FullCatalogues locale={locale}>
        <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
      </FullCatalogues>
    ));
    expect(lines().at(3)).toBe("Copyright (C) 2026 David Sykora");
  });

  it("LL-13 is the adaptive dialog with a text close action, and closes with it", () => {
    const onClose = vi.fn();
    render(() => <AboutDialog open={true} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "About" });
    expect(dialog.className).toContain("adaptive");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("LL-13 renders nothing while it is closed", () => {
    render(() => <AboutDialog open={false} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("AN-10 the notice of the About dialog", () => {
  const NOTICE_EN = "This instance measures visits and the use of the app (no cookies).";
  const NOTICE_RECORDING_EN =
    "This instance measures visits and the use of the app and records the screen (no cookies; the content of the fields you type in is hidden). The switch below turns off the recording only, not the measurement.";

  it.each([
    ["cs", "Tato instance měří návštěvnost a používání aplikace (bez cookies)."],
    ["en", NOTICE_EN],
    ["uk", "Цей сервер вимірює відвідуваність і використання застосунку (без cookies)."],
  ])(
    "AN-10 shows the paragraph in %s below the version line when analytics is on",
    (locale, notice) => {
      const { runtime } = startedAnalytics(false);
      render(() =>
        withAnalytics(runtime, () => (
          <FullCatalogues locale={locale}>
            <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
          </FullCatalogues>
        )),
      );
      expect(lines().at(2)).toBe(notice);
      expect(lines()).toHaveLength(6);
      expect(screen.queryByRole("switch")).toBeNull();
    },
  );

  it.each([
    [
      "cs",
      "Tato instance měří návštěvnost a používání aplikace a nahrává průběh obrazovky (bez cookies; obsah polí, do kterých píšete, se skrývá). Přepínač níže vypne jen nahrávání, ne měření.",
    ],
    [
      "en",
      "This instance measures visits and the use of the app and records the screen (no cookies; the content of the fields you type in is hidden). The switch below turns off the recording only, not the measurement.",
    ],
    [
      "uk",
      "Цей сервер вимірює відвідуваність і використання застосунку та записує перебіг екрана (без cookies; вміст полів, у які ви вводите текст, приховується). Перемикач нижче вимикає лише запис, а не вимірювання.",
    ],
  ])(
    "AR-04 shows the recording notice in %s instead of the visits notice when a recorder is configured",
    (locale, notice) => {
      const { runtime } = startedAnalytics(true);
      render(() =>
        withAnalytics(runtime, () => (
          <FullCatalogues locale={locale}>
            <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
          </FullCatalogues>
        )),
      );
      expect(lines().at(2)).toBe(notice);
      expect(lines()).not.toContain(NOTICE_EN);
      expect(lines()).toHaveLength(6);
      expect(screen.getByRole("switch")).toBeTruthy();
    },
  );

  it("AR-04 AR-03 puts the switch after the recording notice, on by default", () => {
    const { runtime } = startedAnalytics(true);
    render(() =>
      withAnalytics(runtime, () => (
        <FullCatalogues>
          <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
        </FullCatalogues>
      )),
    );
    const paragraph = screen.getByText(NOTICE_RECORDING_EN);
    const toggle = screen.getByRole("switch", { name: "Screen recording" });
    expect(paragraph.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(
      0,
    );
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("AR-03 switching off stores the refusal and shows the reload hint; switching on removes it", () => {
    const { runtime, store } = startedAnalytics(true);
    render(() =>
      withAnalytics(runtime, () => (
        <FullCatalogues>
          <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
        </FullCatalogues>
      )),
    );
    const toggle = screen.getByRole("switch", { name: "Screen recording" });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(store.values.has(REPLAY_CONSENT_KEY)).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Takes effect after the page reloads.");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(store.values.has(REPLAY_CONSENT_KEY)).toBe(false);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("AR-03 shows the switch off and no reload hint for a stored refusal, and nothing is written", () => {
    const { runtime, store } = startedAnalytics(
      true,
      JSON.stringify({ choice: "denied", atMs: TEST_NOW_MS }),
    );
    render(() =>
      withAnalytics(runtime, () => (
        <FullCatalogues>
          <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
        </FullCatalogues>
      )),
    );
    expect(
      screen.getByRole("switch", { name: "Screen recording" }).getAttribute("aria-checked"),
    ).toBe("false");
    expect(screen.queryByRole("status")).toBeNull();
    expect(store.writes).toEqual([]);
  });

  it("AN-10 leaves the dialog as it was when analytics is off", () => {
    render(() =>
      withAnalytics(undefined, () => (
        <AboutDialog open={true} onClose={vi.fn()} repositoryUrl="" />
      )),
    );
    expect(lines()).toHaveLength(5);
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
