import { cleanup, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { createResource, createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { Catalogue, MissingTranslation } from "@openresus/i18n";

import { createTestServices } from "../device-host/services.test-support.js";
import { createCatalogueStore } from "../i18n/catalogue-store.js";
import { LocaleContext } from "../i18n/locale-choice.js";
import { createReactiveTranslator } from "../i18n/reactive-translator.js";
import { TranslatorContext, useTranslator } from "../i18n/translator-context.js";
import { useServices } from "../services/services-context.js";
import { FlipQuery, RecordingStore, themeServices } from "../theme/theme.test-support.js";
import { ThemeProvider } from "../theme/ThemeProvider.js";
import { lazyRoute } from "./lazy-route.js";
import { RouteEnvironmentContext, RouteEnvironmentError } from "./route-environment.js";

import type { CatalogueStore } from "../i18n/catalogue-store.js";
import type { LocaleChoice } from "../i18n/locale-choice.js";
import type { AppServices } from "../services/app-services.js";
import type { RoutePageModule } from "./lazy-route.js";
import type { RouteEnvironment } from "./route-environment.js";
import type { Component } from "solid-js";

/** The services the page was given. */
let servicesSeen: AppServices | undefined;

afterEach(() => {
  cleanup();
  servicesSeen = undefined;
  document.documentElement.removeAttribute("data-theme");
});

/** A promise the test settles by hand, so it can look at the route while it loads. */
interface Deferred<TValue> {
  readonly promise: Promise<TValue>;
  readonly resolve: (value: TValue) => void;
  readonly reject: (error: Error) => void;
}

function deferred<TValue>(): Deferred<TValue> {
  let resolve: Deferred<TValue>["resolve"] = () => undefined;
  let reject: Deferred<TValue>["reject"] = () => undefined;
  const promise = new Promise<TValue>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function pageModule(page: Component): RoutePageModule {
  return { default: page };
}

/** The one key the test page shows; the entry catalogues do not have it. */
const PAGE_KEY = "controlPanel.shell.connecting";

const Page: Component = () => {
  const { t } = useTranslator();
  servicesSeen = useServices();
  return <main data-testid="page">{t(PAGE_KEY)}</main>;
};

/** Options of {@link mount}. */
interface MountOptions {
  readonly loadServices?: RouteEnvironment["loadServices"];
  /** Loads the complete catalogue of a language; the generated one by default. */
  readonly loadCatalogue?: (locale: string) => Promise<Catalogue>;
  /** The language of the app; English by default. */
  readonly locale?: string;
}

interface Mounted {
  readonly services: AppServices;
  readonly store: CatalogueStore;
  readonly loadServices: ReturnType<typeof vi.fn<RouteEnvironment["loadServices"]>>;
  readonly loadCatalogue: ReturnType<typeof vi.fn<(locale: string) => Promise<Catalogue>>>;
  /** Every key the translator of the page could not find. */
  readonly missing: MissingTranslation[];
}

/** The complete catalogue of a language. */
function fullCatalogue(locale: string): Catalogue {
  return new Map(Object.entries(catalogues)).get(locale) ?? {};
}

function completeCatalogue(locale: string): Promise<Catalogue> {
  return Promise.resolve(fullCatalogue(locale));
}

/**
 * Mounts a route over fakes. The translator reads the catalogues of the store, which start as the
 * entry (only `common`), so a page that renders before the complete catalogue arrives reports
 * missing keys.
 */
function mount(route: Component, options: MountOptions = {}): Mounted {
  const { services } = createTestServices();
  const defaultLoad: RouteEnvironment["loadServices"] = () => Promise.resolve(services);
  const loadServices = vi.fn<RouteEnvironment["loadServices"]>(options.loadServices ?? defaultLoad);
  const loadCatalogue = vi.fn<(locale: string) => Promise<Catalogue>>(
    options.loadCatalogue ?? completeCatalogue,
  );
  const locale = options.locale ?? "en";
  const missing: MissingTranslation[] = [];
  const store = createRoot(() =>
    createCatalogueStore({
      entry: {
        en: { common: catalogues["en"]?.["common"] ?? {} },
        cs: { common: catalogues["cs"]?.["common"] ?? {} },
      },
      load: loadCatalogue,
    }),
  );
  const Route = route;
  const Providers: Component = () => {
    const translator = createReactiveTranslator(
      () => locale,
      store.catalogues,
      (event) => missing.push(event),
    );
    const choice: LocaleChoice = {
      locale: () => locale,
      setLocale: () => undefined,
      refusals: () => 0,
    };
    return (
      <TranslatorContext.Provider value={translator}>
        <LocaleContext.Provider value={choice}>
          <ThemeProvider services={themeServices(new FlipQuery(true), new RecordingStore())}>
            <RouteEnvironmentContext.Provider value={{ catalogues: store, loadServices }}>
              <Route />
            </RouteEnvironmentContext.Provider>
          </ThemeProvider>
        </LocaleContext.Provider>
      </TranslatorContext.Provider>
    );
  };
  render(() => <Providers />);
  return { services, store, loadServices, loadCatalogue, missing };
}

describe("lazy route", () => {
  it("LB-01 loads the code of the page when the route opens, not before", async () => {
    const load = vi.fn(() => Promise.resolve(pageModule(Page)));
    const Route = lazyRoute({ scope: "viewer", load });
    expect(load).not.toHaveBeenCalled();
    mount(Route);
    expect(await screen.findByTestId("page")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("LB-02 shows a quiet busy state with an accessible name while the code loads, then the page", async () => {
    const pending = deferred<RoutePageModule>();
    mount(lazyRoute({ scope: "viewer", load: () => pending.promise }));
    const busy = screen.getByRole("status", { name: "Loading the page" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.textContent).toBe("");
    expect(screen.queryByTestId("page")).toBeNull();
    pending.resolve(pageModule(Page));
    expect(await screen.findByTestId("page")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it.each([
    ["viewer", "light"],
    ["dark", "dark"],
  ] as const)("LB-02 shows the busy state in the theme of a %s route (%s here)", (scope, theme) => {
    const pending = deferred<RoutePageModule>();
    mount(lazyRoute({ scope, load: () => pending.promise }));
    expect(document.documentElement.getAttribute("data-theme")).toBe(theme);
  });

  it("LB-02 shows the failed state in the theme of the route too", async () => {
    mount(lazyRoute({ scope: "dark", load: () => Promise.reject(new Error("offline")) }));
    await screen.findByRole("alert");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("LB-02 shows a message and Try again when the code cannot be fetched, and the button loads it", async () => {
    const load = vi
      .fn<() => Promise<RoutePageModule>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(pageModule(Page));
    mount(lazyRoute({ scope: "viewer", load }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("The page could not be loaded.");
    expect(screen.queryByTestId("page")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("page")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("LB-02 reports a failure of the services like a failure of the code", async () => {
    const loadServices = vi
      .fn<RouteEnvironment["loadServices"]>()
      .mockRejectedValueOnce(new Error("offline"));
    const { services } = mount(
      lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Page)) }),
      { loadServices },
    );
    await screen.findByRole("alert");
    loadServices.mockResolvedValueOnce(services);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("page")).toBeTruthy();
  });

  it.each(["en", "cs"])(
    "LB-03 holds the page back until the complete catalogue of %s is loaded, so t reports no missing key",
    async (locale) => {
      const pending = deferred<Catalogue>();
      const { missing, loadCatalogue } = mount(
        lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Page)) }),
        { locale, loadCatalogue: () => pending.promise },
      );
      // The code is there at once, the catalogue is not: the page must not render yet.
      await waitFor(() => {
        expect(loadCatalogue).toHaveBeenCalledWith(locale);
      });
      // Give a route that does not wait for the catalogue plenty of turns to render the page.
      for (let step = 0; step < 20; step += 1) {
        await Promise.resolve();
      }
      expect(screen.queryByTestId("page")).toBeNull();
      expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
      expect(missing).toEqual([]);
      pending.resolve(fullCatalogue(locale));
      const page = await screen.findByTestId("page");
      expect(page.textContent).toBe(createTranslator({ locale, catalogues }).t(PAGE_KEY));
      expect(page.textContent).not.toBe(PAGE_KEY);
      expect(missing).toEqual([]);
    },
  );

  it("LB-03 LB-02 shows the failed state when the catalogue cannot be loaded, and Try again renders the page", async () => {
    const { loadCatalogue, missing } = mount(
      lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Page)) }),
      {
        loadCatalogue: vi
          .fn<(locale: string) => Promise<Catalogue>>()
          .mockRejectedValueOnce(new Error("offline"))
          .mockImplementation(completeCatalogue),
      },
    );
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The page could not be loaded.",
    );
    expect(screen.queryByTestId("page")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId("page")).toBeTruthy();
    expect(loadCatalogue).toHaveBeenCalledTimes(2);
    expect(missing).toEqual([]);
  });

  it("LB-03 holds the complete catalogue while the route is open and releases it when the route is left", async () => {
    const { store } = mount(
      lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Page)) }),
    );
    await screen.findByTestId("page");
    expect(store.wanted()).toBe(true);
    cleanup();
    expect(store.wanted()).toBe(false);
  });

  it("LB-01 provides the services to the page and loads them with the page", async () => {
    const { services, loadServices } = mount(
      lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Page)) }),
    );
    await screen.findByTestId("page");
    expect(servicesSeen).toBe(services);
    expect(loadServices).toHaveBeenCalledTimes(1);
  });

  it("LB-02 does not bring the busy state back when the page reads a resource of its own", async () => {
    const answer = deferred<string>();
    const Reading: Component = () => {
      const [value] = createResource(() => answer.promise);
      return <p data-testid="reading">{value() ?? "waiting"}</p>;
    };
    mount(lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Reading)) }));
    expect((await screen.findByTestId("reading")).textContent).toBe("waiting");
    expect(screen.queryByRole("status")).toBeNull();
    answer.resolve("done");
    await waitFor(() => {
      expect(screen.getByTestId("reading").textContent).toBe("done");
    });
  });

  it("LB-01 throws a RouteEnvironmentError when a route renders without the app root around it", () => {
    const Route = lazyRoute({ scope: "viewer", load: () => Promise.resolve(pageModule(Page)) });
    expect(() => render(() => <Route />)).toThrow(RouteEnvironmentError);
  });
});
