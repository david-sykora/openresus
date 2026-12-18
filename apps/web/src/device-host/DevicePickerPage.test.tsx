import { cleanup, render, screen, within } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { MessageTree, Translator } from "@openresus/i18n";

import { App } from "../App.js";
import { deviceRegistry } from "../devices/registry.js";
import {
  ROUTE_PRELOAD_TIMEOUT_MS,
  preloadCatalogues,
  routeLoaded,
} from "../routes/route.test-support.js";
import { createTestDevice } from "./device.test-support.js";
import { createTestServices, publicInfoBody } from "./services.test-support.js";

import type { HttpResponse } from "../services/app-services.js";
import type { HttpBehaviour, TestServices } from "./services.test-support.js";

const translator = createTranslator({ locale: "en", catalogues });

function visit(path: string): void {
  window.history.pushState({}, "", path);
}

beforeAll(async () => {
  // Lazy routes import their modules when opened; Vite transforms them on first use (LB-01).
  await import("./DevicePickerPage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  visit("/d/AB3K9Q");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderPicker(http?: HttpBehaviour, withDevice = true): TestServices {
  const testServices = createTestServices({
    devices: withDevice ? [createTestDevice().definition] : [],
    ...(http === undefined ? {} : { http }),
  });
  render(() => <App services={testServices.services} />);
  return testServices;
}

async function alertText(): Promise<string | null> {
  return (await screen.findByRole("alert")).textContent;
}

/** The text of the line "Training <code>" (the word and the code), or `null` when the page draws none (SX-81). */
function trainingLineText(
  label = translator.t("common.deviceHost.picker.trainingLabel"),
): string | null {
  return screen.queryByText(label)?.parentElement?.textContent ?? null;
}

/** The name of the device of {@link createTestDevice}: the app name. */
const TEST_DEVICE_NAME = translator.t("common.app.name");

/** The "back to the landing page" link of a state without rows. */
function backLink(): HTMLElement {
  return screen.getByRole("link", { name: translator.t("common.deviceHost.picker.back") });
}

describe("device picker", () => {
  it("SX-82 MP-25 shows the line Training and the code and a status message, no rows, while the session is looked up", async () => {
    const { services } = createTestServices({ devices: [createTestDevice().definition] });
    const unanswered = new Promise<HttpResponse>(() => {
      // The server never answers, so the lookup stays pending.
    });
    render(() => <App services={{ ...services, httpGet: () => unanswered }} />);
    await routeLoaded();
    expect(screen.getByRole("status").textContent).toBe(
      translator.t("common.deviceHost.picker.loading"),
    );
    expect(trainingLineText()).toBe("Training AB3K9Q");
    expect(screen.queryAllByRole("link")).toEqual([]);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("lists the allowed devices of the registry as links to the device page", async () => {
    const { requests } = renderPicker();
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: translator.t("common.deviceHost.picker.title"),
      }),
    ).toBeTruthy();
    const link = screen.getByRole("link", { name: TEST_DEVICE_NAME });
    expect(link.getAttribute("href")).toBe("/d/AB3K9Q/monitor-l15");
    expect(requests).toEqual(["/api/sessions/AB3K9Q/public"]);
  });

  it("SX-82 MP-25 says so when the app has none of the allowed devices, with the line Training and the way back", async () => {
    renderPicker(undefined, false);
    expect(await alertText()).toBe(translator.t("common.deviceHost.picker.noDevices"));
    expect(trainingLineText()).toBe("Training AB3K9Q");
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(backLink().getAttribute("href")).toBe("/");
  });

  describe("states (MP-25)", () => {
    /** The error texts of the lookup; none of them has a parameter. */
    type LookupErrorKey =
      | "common.deviceHost.error.notFound"
      | "common.deviceHost.error.sessionEnded"
      | "common.deviceHost.error.invalidCode"
      | "common.deviceHost.error.rateLimited"
      | "common.deviceHost.error.unavailable";

    it.each<readonly [string, HttpBehaviour, LookupErrorKey]>([
      [
        "an unknown code",
        { status: 404, body: { error: "notFound" } },
        "common.deviceHost.error.notFound",
      ],
      [
        "an ended session",
        { status: 200, body: publicInfoBody("ended") },
        "common.deviceHost.error.sessionEnded",
      ],
      [
        "a refused code",
        { status: 400, body: { error: "invalidPayload" } },
        "common.deviceHost.error.invalidCode",
      ],
      [
        "limited requests",
        { status: 429, body: { error: "rateLimited" } },
        "common.deviceHost.error.rateLimited",
      ],
      ["a network failure", "networkFailure", "common.deviceHost.error.unavailable"],
    ])(
      "SX-82 MP-25 shows %s as an alert under the line Training and the code, with the way back",
      async (_name, http, key) => {
        renderPicker(http);
        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toBe(translator.t(key));
        expect(alert.querySelector("svg")?.getAttribute("data-icon")).toBe("alert-circle");
        expect(trainingLineText()).toBe("Training AB3K9Q");
        expect(screen.queryByRole("navigation")).toBeNull();
        expect(backLink().getAttribute("href")).toBe("/");
        expect(backLink().textContent).toBe(translator.t("common.deviceHost.picker.back"));
      },
    );

    it("SX-82 MP-25 shows a translated error for a code of the wrong shape without asking the server and no line Training", async () => {
      visit("/d/nope");
      const { requests } = renderPicker();
      expect(await alertText()).toBe(translator.t("common.deviceHost.error.invalidCode"));
      expect(requests).toEqual([]);
      expect(trainingLineText()).toBeNull();
      expect(backLink().getAttribute("href")).toBe("/");
    });

    it("SX-82 MP-25 writes the code of the line Training from the address in capitals", async () => {
      visit("/d/ab3k9q");
      renderPicker();
      await screen.findAllByRole("link", { name: TEST_DEVICE_NAME });
      expect(trainingLineText()).toBe("Training AB3K9Q");
    });

    it.each<HttpBehaviour>([
      "notJson",
      { status: 500, body: { error: "internal" } },
      { status: 500, body: "not an error body" },
      {
        status: 200,
        body: { allowedDevices: "all", status: "running", lockedDevices: [] },
      },
      {
        status: 200,
        body: { allowedDevices: ["unknown-device"], status: "running", lockedDevices: [] },
      },
    ])("shows the unavailable error when the server answer is unusable (%j)", async (http) => {
      renderPicker(http);
      expect(await alertText()).toBe(translator.t("common.deviceHost.error.unavailable"));
    });

    it("shows the texts in Czech for a Czech browser", async () => {
      vi.spyOn(navigator, "languages", "get").mockReturnValue(["cs-CZ"]);
      const czech = createTranslator({ locale: "cs", catalogues });
      renderPicker({ status: 404, body: { error: "notFound" } });
      expect(await alertText()).toBe(czech.t("common.deviceHost.error.notFound"));
      expect(
        screen.getByRole("link", { name: czech.t("common.deviceHost.picker.back") }).textContent,
      ).toBe("← Úvod");
    });
  });

  describe("the header (MP-21)", () => {
    it("LL-41 MP-21 has the logo tile before the name as text, the language select and the theme button, and no back link or code pill", async () => {
      renderPicker();
      await screen.findAllByRole("link", { name: TEST_DEVICE_NAME });
      const header = screen.getByRole("banner");
      expect(header.textContent).toContain(translator.t("common.app.name"));
      const logo = header.querySelector("svg[data-icon='logo']");
      expect(logo?.getAttribute("aria-hidden")).toBe("true");
      expect(logo?.parentElement?.nextElementSibling?.textContent).toBe(
        translator.t("common.app.name"),
      );
      expect(within(header).getByRole("combobox", { name: "Language" })).toBeTruthy();
      expect(within(header).getByRole("button", { name: /mode$/u })).toBeTruthy();
      expect(within(header).queryAllByRole("link")).toEqual([]);
      expect(header.querySelector("h1")).toBeNull();
      expect(
        screen.queryByRole("link", { name: translator.t("common.deviceHost.picker.back") }),
      ).toBeNull();
    });
  });

  describe("the models of the session (MP-08, MP-22)", () => {
    function renderAll(lockedDevices: readonly Record<string, unknown>[] = []): void {
      const all = {
        allowedDevices: ["monitor-g1", "monitor-d3", "monitor-b8", "monitor-c3", "monitor-l15"],
        status: "running",
        lockedDevices,
      };
      const { services } = createTestServices({
        devices: deviceRegistry,
        http: { status: 200, body: all },
      });
      render(() => <App services={services} />);
    }

    function listed(): string[] {
      return screen.getAllByRole("listitem").map((item) => item.textContent);
    }

    it("MP-22 G1-PLT-061 lists the five models in the order of the registry with their kinds, MonitorG1 last as a monitor and defibrillator, in a navigation named by the heading", async () => {
      renderAll();
      await screen.findAllByRole("link", { name: /Monitor/u });
      const nav = screen.getByRole("navigation", {
        name: translator.t("common.deviceHost.picker.title"),
      });
      expect(
        within(nav)
          .getAllByRole("link")
          .map((link) => link.getAttribute("href")),
      ).toEqual([
        "/d/AB3K9Q/monitor-l15",
        "/d/AB3K9Q/monitor-c3",
        "/d/AB3K9Q/monitor-b8",
        "/d/AB3K9Q/monitor-d3",
        "/d/AB3K9Q/monitor-g1",
      ]);
      expect(listed()).toEqual([
        "MonitorL15Monitor / defibrillator",
        "MonitorC3Monitor / defibrillator",
        "MonitorB8Patient monitor",
        "MonitorD3Monitor / defibrillator",
        "MonitorG1Monitor / defibrillator",
      ]);
    });

    it("MP-31 MP-32 MP-28 shows the device front of each listed model in a band before its text, in the order of the list, as decoration", async () => {
      renderAll();
      await screen.findAllByRole("link", { name: /Monitor/u });
      const cards = screen.getAllByRole("listitem").map((item) => item.firstElementChild);
      const files = cards.map((card) => {
        expect(card?.children[0]?.className).toContain("band");
        const image = card?.querySelector("img");
        expect(image?.getAttribute("alt")).toBe("");
        return /monitor-(\w+)-device-640/u.exec(image?.getAttribute("src") ?? "")?.[1];
      });
      expect(files).toEqual(["l15", "c3", "b8", "d3", "g1"]);
      expect(screen.queryAllByRole("img")).toEqual([]);
    });

    it("MP-31 requests no picture of a model the session does not allow", async () => {
      const { services } = createTestServices({
        devices: deviceRegistry,
        http: { status: 200, body: publicInfoBody("running") },
      });
      render(() => <App services={services} />);
      await screen.findAllByRole("link", { name: /Monitor/u });
      const sources = Array.from(document.querySelectorAll("main img")).map((image) =>
        image.getAttribute("src"),
      );
      expect(sources).toHaveLength(1);
      expect(sources[0]).toContain("monitor-l15-device-640");
    });

    it("MP-33 shows the picture of a locked model in its card, which is still a group and not a link", async () => {
      renderAll([{ deviceId: "monitor-b8", missingActions: ["defibrillate"] }]);
      await screen.findAllByRole("link", { name: /Monitor/u });
      const row = screen.getByRole("group", { name: "MonitorB8" });
      expect(row.querySelector("img")?.getAttribute("src")).toContain("monitor-b8-device-640");
      expect(row.children[0]?.className).toContain("band");
    });

    it("MP-22 names a link by the model and describes it by its kind, and hides the chevron", async () => {
      renderAll();
      const link = await screen.findByRole("link", { name: "MonitorB8" });
      expect(link.getAttribute("aria-labelledby")).not.toBeNull();
      const described = document.getElementById(link.getAttribute("aria-describedby") ?? "");
      expect(described?.textContent).toBe("Patient monitor");
      const chevron = link.querySelector("svg");
      expect(chevron?.getAttribute("data-icon")).toBe("chevron-right");
      expect(chevron?.getAttribute("aria-hidden")).toBe("true");
    });

    it("SX-81 MP-22 puts the heading, the line Training with the code and the list in this order, with no code box, no lead, no back link and no chosen mark", async () => {
      renderAll();
      await screen.findAllByRole("link", { name: /Monitor/u });
      const main = screen.getByRole("main");
      const order = [
        main.querySelector("h1"),
        main.querySelector("h1 + p"),
        main.querySelector("nav"),
      ];
      expect(order.map((node) => node?.textContent)).toEqual([
        "Choose a device",
        "Training AB3K9Q",
        expect.stringContaining("MonitorL15"),
      ]);
      expect(main.querySelectorAll("p")).toHaveLength(1);
      expect(screen.queryByText(/Choose the model that this device will show/u)).toBeNull();
      expect(screen.queryByText("Training code")).toBeNull();
      expect(
        screen.queryByRole("link", { name: translator.t("common.deviceHost.picker.back") }),
      ).toBeNull();
      expect(main.textContent).not.toMatch(/chosen|zvolen/iu);
    });

    it("SX-81 draws the code of the line in its own element after the word, so the code is selectable text", async () => {
      renderAll();
      await screen.findAllByRole("link", { name: /Monitor/u });
      const line = screen.getByRole("main").querySelector("h1 + p");
      expect(line?.children).toHaveLength(2);
      expect(line?.children[0]?.textContent).toBe("Training");
      expect(line?.children[1]?.textContent).toBe("AB3K9Q");
    });

    it("SX-81 MP-22 writes the texts in Czech for a Czech browser", async () => {
      vi.spyOn(navigator, "languages", "get").mockReturnValue(["cs-CZ"]);
      renderAll();
      await screen.findAllByRole("link", { name: /Monitor/u });
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Vyberte zařízení");
      expect(trainingLineText("Trénink")).toBe("Trénink AB3K9Q");
      expect(listed()).toContain("MonitorB8Monitor pacienta");
      expect(listed()).toContain("MonitorL15Monitor / defibrilátor");
      expect(listed()).toContain("MonitorG1Monitor / defibrilátor");
    });

    it("MP-22 lists only the models the session allows", async () => {
      const { services } = createTestServices({
        devices: deviceRegistry,
        http: { status: 200, body: publicInfoBody("running") },
      });
      render(() => <App services={services} />);
      await screen.findAllByRole("link", { name: /Monitor/u });
      expect(listed()).toEqual(["MonitorL15Monitor / defibrillator"]);
    });

    describe("a model the chosen scenario locks (MP-24)", () => {
      const lockB8 = [
        {
          deviceId: "monitor-b8",
          missingActions: ["defibrillate", "syncChanged", "pacingChanged", "analysisStarted"],
        },
      ];

      it("SX-82 MP-24 is a disabled row, not a link, reachable by Tab, with a lock and the missing words", async () => {
        renderAll(lockB8);
        await screen.findAllByRole("link", { name: /Monitor/u });
        const row = screen.getByRole("group", { name: "MonitorB8" });
        expect(row.getAttribute("aria-disabled")).toBe("true");
        expect(row.getAttribute("tabindex")).toBe("0");
        expect(row.closest("a")).toBeNull();
        expect(screen.queryByRole("link", { name: "MonitorB8" })).toBeNull();
        expect(row.textContent).toBe(
          "MonitorB8Patient monitor" +
            translator.t("common.deviceHost.picker.locked", {
              missing: "defibrillation, synchronised cardioversion, pacing, AED rhythm analysis",
            }),
        );
        const icon = row.querySelector("svg");
        expect(icon?.getAttribute("data-icon")).toBe("lock");
        expect(icon?.getAttribute("aria-hidden")).toBe("true");
        expect(row.querySelector('[data-icon="chevron-right"]')).toBeNull();
      });

      it("SX-82 MP-24 describes the row by its kind and the reason, so the words are read with the name", async () => {
        renderAll(lockB8);
        await screen.findAllByRole("link", { name: /Monitor/u });
        const row = screen.getByRole("group", { name: "MonitorB8" });
        const described = (row.getAttribute("aria-describedby") ?? "")
          .split(" ")
          .map((id) => document.getElementById(id)?.textContent);
        expect(described).toEqual(["Patient monitor", expect.stringContaining("defibrillation")]);
      });

      it("SX-82 MP-24 keeps the row in its place among the others, as a list item like theirs", async () => {
        renderAll(lockB8);
        await screen.findAllByRole("link", { name: /Monitor/u });
        expect(listed().map((text) => text.slice(0, 10))).toEqual([
          "MonitorL15",
          "MonitorC3M",
          "MonitorB8P",
          "MonitorD3M",
          "MonitorG1M",
        ]);
        const locked = screen.getByRole("group", { name: "MonitorB8" });
        const link = screen.getByRole("link", { name: "MonitorL15" });
        expect(locked.parentElement?.tagName).toBe("LI");
        expect(link.parentElement?.tagName).toBe("LI");
        expect(locked.className).toContain("row");
        expect(link.className).toContain("row");
      });

      it("SX-82 MP-24 writes the words in Czech for a Czech browser", async () => {
        vi.spyOn(navigator, "languages", "get").mockReturnValue(["cs-CZ"]);
        const czech = createTranslator({ locale: "cs", catalogues });
        renderAll(lockB8);
        await screen.findAllByRole("link", { name: /Monitor/u });
        expect(screen.getByRole("group", { name: "MonitorB8" }).textContent).toContain(
          czech.t("common.deviceHost.picker.locked", {
            missing: "defibrilaci, synchronizovanou kardioverzi, stimulaci, analýzu rytmu AED",
          }),
        );
      });

      it("SX-82 MP-24 G1-PLT-061 locks MonitorG1, the last row, with the missing 12-lead named and no link", async () => {
        renderAll([{ deviceId: "monitor-g1", missingActions: ["twelveLeadAcquired"] }]);
        await screen.findAllByRole("link", { name: /Monitor/u });
        const row = screen.getByRole("group", { name: "MonitorG1" });
        expect(row.getAttribute("aria-disabled")).toBe("true");
        expect(row.closest("a")).toBeNull();
        expect(screen.queryByRole("link", { name: "MonitorG1" })).toBeNull();
        expect(row.textContent).toBe(
          "MonitorG1Monitor / defibrillator" +
            translator.t("common.deviceHost.picker.locked", { missing: "a 12-lead ECG" }),
        );
        expect(row.parentElement?.tagName).toBe("LI");
        expect(listed().at(-1)).toBe(row.textContent);
      });

      it("SX-82 MP-24 names the five words of the actions a scenario can need", async () => {
        renderAll([
          {
            deviceId: "monitor-b8",
            missingActions: [
              "defibrillate",
              "syncChanged",
              "pacingChanged",
              "analysisStarted",
              "twelveLeadAcquired",
            ],
          },
        ]);
        await screen.findAllByRole("link", { name: /Monitor/u });
        expect(screen.getByRole("group", { name: "MonitorB8" }).textContent).toContain(
          "defibrillation, synchronised cardioversion, pacing, AED rhythm analysis, a 12-lead ECG",
        );
      });
    });
  });
});

describe("the texts of the picker (MP-26)", () => {
  const LOCALES = ["cs", "en", "uk"] as const;

  function translatorOf(locale: string): Translator {
    return createTranslator({ locale, catalogues, onMissing: vi.fn() });
  }

  /** The messages under `common.deviceHost.picker` of a locale, as a tree. */
  function pickerTree(locale: string): MessageTree {
    const walk = (tree: MessageTree | undefined, path: readonly string[]): MessageTree => {
      const [head, ...rest] = path;
      if (head === undefined) {
        return tree ?? {};
      }
      const child = new Map(Object.entries(tree ?? {})).get(head);
      return walk(typeof child === "string" ? undefined : child, rest);
    };
    return walk(new Map(Object.entries(catalogues)).get(locale), [
      "common",
      "deviceHost",
      "picker",
    ]);
  }

  it.each(LOCALES)(
    "SX-84 MP-26 has every text of the picker in %s, none missing and none empty",
    (locale) => {
      const onMissing = vi.fn();
      const { t } = createTranslator({ locale, catalogues, onMissing });
      const texts = [
        t("common.deviceHost.picker.title"),
        t("common.deviceHost.picker.trainingLabel"),
        t("common.deviceHost.picker.kind.therapy"),
        t("common.deviceHost.picker.kind.monitor"),
        t("common.deviceHost.picker.locked", { missing: "x" }),
        t("common.deviceHost.picker.back"),
        t("common.deviceHost.picker.loading"),
        t("common.deviceHost.picker.noDevices"),
      ];
      expect(texts.every((text) => text.length > 0)).toBe(true);
      expect(onMissing).not.toHaveBeenCalled();
    },
  );

  it.each(LOCALES)("MP-26 has no keys title with a code, choose and chosen in %s", (locale) => {
    const keys = Object.keys(pickerTree(locale));
    expect(keys).not.toContain("choose");
    expect(keys).not.toContain("chosen");
    expect(translatorOf(locale).t("common.deviceHost.picker.title")).not.toMatch(/[{}]/u);
  });

  it("SX-84 MP-26 uses the wording of the training and of the device in every language", () => {
    expect(translatorOf("cs").t("common.deviceHost.picker.trainingLabel")).toBe("Trénink");
    expect(translatorOf("en").t("common.deviceHost.picker.trainingLabel")).toBe("Training");
    expect(translatorOf("uk").t("common.deviceHost.picker.trainingLabel")).toBe("Тренування");
    expect(translatorOf("cs").t("common.deviceHost.picker.title")).toBe("Vyberte zařízení");
    expect(translatorOf("en").t("common.deviceHost.picker.title")).toBe("Choose a device");
    expect(translatorOf("uk").t("common.deviceHost.picker.title")).toBe("Оберіть пристрій");
    expect(translatorOf("cs").t("common.deviceHost.picker.back")).toBe("← Úvod");
  });

  it.each(LOCALES)(
    "SX-84 has removed the lead and the code label, which nothing reads, in %s",
    (locale) => {
      const keys = Object.keys(pickerTree(locale));
      expect(keys).not.toContain("lead");
      expect(keys).not.toContain("codeLabel");
      expect(keys).toContain("trainingLabel");
    },
  );
});
