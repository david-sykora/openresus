import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../../styles/css-rules.test-support.js";
import { catalogueOf, detailOf, listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import LIST_ROW from "./scenario-list-row.module.css?raw";
import LIST from "./scenario-list.module.css?raw";
import { monitor, renderSection } from "./scenario-section.test-support.js";

import type { Rendered } from "../scenario/scenario.test-support.js";
import type { SectionOptions } from "./scenario-section.test-support.js";

afterEach(() => {
  cleanup();
});

const als = listItemOf("als-adult", {
  title: "ALS dospělý",
  summary: "Muž (62) se zhroutil při námaze.",
  deviceActions: ["analysisStarted", "defibrillate", "twelveLeadAcquired"],
});
const hypothermia = listItemOf("hypothermic-arrest", {
  title: "Zástava při hypotermii",
  summary: "Podchlazení.",
});
const bradycardia = listItemOf("bradycardia-pacing", {
  title: "Bradykardie a stimulace",
  summary: "Pomalý puls.",
  category: "rhythm",
  deviceActions: ["pacingChanged", "syncChanged"],
});
const postRosc = listItemOf("post-rosc-adult", {
  title: "Péče po ROSC",
  summary: "Péče po obnovení oběhu.",
  category: "postRosc",
  deviceActions: ["twelveLeadAcquired"],
});
const sepsis = listItemOf("sepsis", {
  title: "Sepse",
  summary: "Septický šok.",
  category: "breathing",
  deviceActions: [],
});
const ITEMS = [als, hypothermia, bradycardia, postRosc, sepsis];

const CATALOGUE = catalogueOf(
  ITEMS,
  ITEMS.map((item) => detailOf(item.id, { title: item.title })),
);

/** The section with the list open: "Scenario" is chosen with nothing picked. */
function list(options: Partial<SectionOptions> = {}): Rendered {
  const rendered = renderSection({ catalogue: CATALOGUE, ...options });
  // The second option of the mode choice, "Scenario" in every language.
  fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
  return rendered;
}

/** The toggle of a category card or of the locked group, by the start of its name. */
function toggle(name: RegExp): HTMLElement {
  return screen.getByRole("button", { name });
}

/** The toggle of the locked group, once the list is there. */
function lockedToggle(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: /^Not possible with the connected/u });
}

describe("SX-62 search", () => {
  it("SX-62 SX-21 AR-05 shows the label Search scenarios, a masked search field with the placeholder and no patient filter", async () => {
    list();
    const field = await screen.findByLabelText("Search scenarios");
    expect(field.getAttribute("placeholder")).toBe("Scenario name");
    expect(field.getAttribute("type")).toBeNull();
    expect(field.hasAttribute("data-analytics-mask")).toBe(true);
    expect(screen.getByRole("heading", { level: 2, name: "Scenario" })).toBeTruthy();
    expect(screen.queryByRole("radiogroup", { name: "Patient" })).toBeNull();
  });

  it("SX-62 SX-21 filters the scenarios by title and summary, ignoring accents and case, and opens the matching categories", async () => {
    list();
    const field = await screen.findByLabelText("Search scenarios");
    fireEvent.input(field, { target: { value: "NAMAZE" } });
    expect(await screen.findByRole("button", { name: "ALS dospělý Choose" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Sepse/u })).toBeNull();
    fireEvent.input(field, { target: { value: "septicky" } });
    expect(await screen.findByRole("button", { name: "Sepse Choose" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /ALS dospělý/u })).toBeNull();
    expect(toggle(/^Breathlessness and shock/u).getAttribute("aria-expanded")).toBe("true");
  });

  it("SX-62 SX-21 says that nothing matches in a live region under the field, and takes the line away again", async () => {
    list();
    const field = await screen.findByLabelText("Search scenarios");
    fireEvent.input(field, { target: { value: "zzzz" } });
    const line = await screen.findByText("No scenario matches.");
    expect(line.getAttribute("role")).toBe("status");
    fireEvent.input(field, { target: { value: "" } });
    await waitFor(() => {
      expect(screen.queryByText("No scenario matches.")).toBeNull();
    });
  });

  it("SX-62 shows the list while it loads and says so when it could not be read", async () => {
    list({
      catalogue: {
        list: () => Promise.resolve(undefined),
        detail: () => Promise.resolve(undefined),
      },
    });
    expect(await screen.findByText("The scenarios could not be loaded.")).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("SX-62 says the list is loading until the catalogue answers", () => {
    list({
      catalogue: {
        list: () => new Promise(() => undefined),
        detail: () => Promise.resolve(undefined),
      },
    });
    expect(screen.getByText("Loading the list…")).toBeTruthy();
    expect(screen.getByLabelText("Search scenarios")).toBeTruthy();
  });
});

describe("SX-62 category cards and rows", () => {
  it("SX-62 lists the categories that have a scenario as cards in the order of the list, the name in sentence case with the count", async () => {
    list();
    await screen.findByRole("button", { name: /^Cardiac arrest/u });
    const names = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(names).toEqual([
      "Cardiac arrest2 scenarios",
      "Arrhythmia with a pulse1 scenario",
      "After ROSC1 scenario",
      "Breathlessness and shock1 scenario",
      // The block of the import stands at the end of the list (SI-60).
      "Custom scenario",
    ]);
    expect(screen.queryByText(/Trauma/u)).toBeNull();
  });

  it("SX-62 opens only the first card, and shows the others folded with their names", async () => {
    list();
    expect(
      (await screen.findByRole("button", { name: /^Cardiac arrest/u })).getAttribute(
        "aria-expanded",
      ),
    ).toBe("true");
    for (const name of [/^Arrhythmia/u, /^After ROSC/u, /^Breathlessness/u]) {
      expect(toggle(name).getAttribute("aria-expanded")).toBe("false");
    }
    expect(
      screen.getAllByRole("button", { name: / Choose$/u }).map((row) => row.textContent),
    ).toEqual(["ALS dospělý Choose", "Zástava při hypotermii Choose"]);
  });

  it("SX-62 opens and folds a card with its toggle, and keeps it open while the others change", async () => {
    list();
    const rhythm = await screen.findByRole("button", { name: /^Arrhythmia/u });
    fireEvent.click(rhythm);
    expect(rhythm.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /Bradykardie/u })).toBeTruthy();
    fireEvent.click(toggle(/^Cardiac arrest/u));
    expect(screen.queryByRole("button", { name: /ALS dospělý/u })).toBeNull();
    expect(screen.getByRole("button", { name: /Bradykardie/u })).toBeTruthy();
  });

  it("SX-62 opens every matching card while searching and restores the open cards when the search is cleared", async () => {
    list();
    const field = await screen.findByLabelText("Search scenarios");
    fireEvent.click(await screen.findByRole("button", { name: /^After ROSC/u }));
    fireEvent.click(toggle(/^Cardiac arrest/u));
    fireEvent.input(field, { target: { value: "o" } });
    for (const name of [/^Cardiac arrest/u, /^Arrhythmia/u, /^After ROSC/u]) {
      expect(toggle(name).getAttribute("aria-expanded")).toBe("true");
    }
    fireEvent.input(field, { target: { value: "" } });
    await waitFor(() => {
      expect(toggle(/^Cardiac arrest/u).getAttribute("aria-expanded")).toBe("false");
    });
    expect(toggle(/^After ROSC/u).getAttribute("aria-expanded")).toBe("true");
  });

  it("SX-62 draws a row as one button with the title and the underlined word Choose, its name the title and the word", async () => {
    list();
    const row = await screen.findByRole<HTMLButtonElement>("button", {
      name: "ALS dospělý Choose",
    });
    expect(row.tagName).toBe("BUTTON");
    expect(row.querySelector("a")).toBeNull();
    expect(within(row).getByText("ALS dospělý")).toBeTruthy();
    expect(declarationsOf(LIST_ROW, ".row").get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(LIST_ROW, ".action").get("text-decoration")).toBe("underline");
  });

  it("SX-62 reaches every toggle and every row with the keyboard, in the order of the page", async () => {
    list();
    await screen.findByRole("button", { name: /^Cardiac arrest/u });
    const reachable = [...document.querySelectorAll<HTMLElement>("button")].filter(
      (element) => element.tabIndex >= 0,
    );
    expect(reachable.map((element) => element.textContent.replace(/\d+ scenarios?/u, ""))).toEqual([
      "Scenario",
      "Cardiac arrest",
      "ALS dospělý Choose",
      "Zástava při hypotermii Choose",
      "Arrhythmia with a pulse",
      "After ROSC",
      "Breathlessness and shock",
      // The button of the import block (SI-60).
      "Upload a .yaml file",
    ]);
  });

  it("SX-62 lets the list scroll with the page and never shows the preview of a scenario that is not chosen", async () => {
    list();
    fireEvent.click(await screen.findByRole("button", { name: "ALS dospělý Choose" }));
    expect(screen.queryByText("Muž (62) se zhroutil při námaze.")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Key tasks" })).toBeNull();
    expect(declarationsOf(LIST, ".search").get("display")).toBe("flex");
  });
});

describe("SX-64 the locked group", () => {
  it("SX-64 has no locked group while no monitor is connected", async () => {
    list();
    await screen.findByRole("button", { name: /^Cardiac arrest/u });
    expect(screen.queryByRole("button", { name: /^Not possible with the connected/u })).toBeNull();
    expect(screen.getByRole("button", { name: "ALS dospělý Choose" })).toBeTruthy();
  });

  it("SX-64 puts the scenarios a connected MonitorD3 cannot run in one folded group at the end, headed by the model with the number, the reason under it", async () => {
    list({ models: ["monitor-d3"] });
    const group = await lockedToggle();
    expect(group.textContent).toContain("Not possible with the connected MonitorD3 · 2");
    expect(group.textContent).toContain("They need a 12-lead ECG.");
    expect(group.getAttribute("aria-expanded")).toBe("false");
    expect(group.querySelector("svg[data-icon='lock']")).not.toBeNull();
    // The locked group is the last card; the block of the import follows it (SI-60).
    expect(screen.getAllByRole("heading", { level: 3 }).at(-2)).toBe(group.closest("h3"));
    expect(screen.queryByRole("button", { name: /ALS dospělý/u })).toBeNull();
    expect(toggle(/^Cardiac arrest/u).textContent).toContain("1 scenario");
  });

  it("SX-64 lists the locked scenarios as plain muted rows with a small lock when open: no button, no link, no reason per row", async () => {
    list({ models: ["monitor-d3"] });
    fireEvent.click(await lockedToggle());
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((item) => item.textContent)).toEqual(["ALS dospělý", "Péče po ROSC"]);
    for (const item of rows) {
      expect(item.querySelector("svg[data-icon='lock']")?.getAttribute("width")).toBe("16");
      expect(item.querySelector("button, a")).toBeNull();
    }
    // The only links of the list are the three of the block "Custom scenario" (SI-71).
    expect(screen.queryAllByRole("link")).toHaveLength(3);
    expect(declarationsOf(LIST, ".lockedRow").get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(LIST, ".lockedRow").get("color")).toBe("var(--color-ink-muted)");
  });

  it("SX-64 says one reason line, the union of the words as a disjunction, when the locked scenarios differ on the model", async () => {
    list({ models: ["monitor-b8"] });
    const group = await lockedToggle();
    expect(group.textContent).toContain("Not possible with the connected MonitorB8 · 2");
    expect(group.textContent).toContain(
      "They need defibrillation, synchronised cardioversion, pacing, or AED rhythm analysis.",
    );
  });

  it("SX-64 names every connected model in the heading and gives one reason line for each, in join order", async () => {
    list({ models: ["monitor-b8", "monitor-g1"] });
    const group = await lockedToggle();
    expect(group.textContent).toContain(
      "Not possible with the connected MonitorB8 and MonitorG1 · 1",
    );
    const lines = group.querySelector("[class*='description']")?.textContent.split("\n");
    expect(lines).toEqual([
      "MonitorB8: they need defibrillation, AED rhythm analysis.",
      "MonitorG1: they need AED rhythm analysis, a 12-lead ECG.",
    ]);
  });

  it("SX-64 joins the models of the heading by the list format of the language, and the reasons are Czech in Czech", async () => {
    list({ models: ["monitor-b8", "monitor-g1"], locale: "cs" });
    const group = await screen.findByRole("button", { name: /^Nelze s připojeným/u });
    expect(group.textContent.replace(/\u00a0/gu, " ")).toContain(
      "Nelze s připojeným MonitorB8 a MonitorG1 · 1",
    );
    expect(group.textContent).toContain("MonitorB8: vyžadují defibrilaci, analýzu rytmu AED.");
  });

  it("SX-64 names a model once however many devices of it are connected", async () => {
    list({ models: ["monitor-b8", "monitor-b8"] });
    const group = await lockedToggle();
    expect(group.textContent).toContain("connected MonitorB8 · 2");
    expect(group.textContent).not.toContain("MonitorB8 and MonitorB8");
  });

  it("SX-64 counts only the locked scenarios that match the search, opens the group while searching, and leaves it out when none matches", async () => {
    list({ models: ["monitor-d3"] });
    const field = await screen.findByLabelText("Search scenarios");
    fireEvent.input(field, { target: { value: "alsdospely" } });
    expect(screen.queryByRole("button", { name: /^Not possible with the connected/u })).toBeNull();
    fireEvent.input(field, { target: { value: "dospely" } });
    const group = await lockedToggle();
    expect(group.textContent).toContain("· 1");
    expect(group.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("listitem").textContent).toBe("ALS dospělý");
  });

  it("SX-64 keeps the reason stable while a search narrows the locked scenarios: it stays that of every locked scenario", async () => {
    list({ models: ["monitor-b8"] });
    const field = await screen.findByLabelText("Search scenarios");
    fireEvent.input(field, { target: { value: "bradykardie" } });
    const group = await lockedToggle();
    expect(group.textContent).toContain("· 1");
    expect(group.textContent).toContain("or AED rhythm analysis.");
  });

  it("SX-64 a disconnected monitor does not lock anything", async () => {
    list({ client: { devices: [monitor("monitor-d3", 0, false)] } });
    await screen.findByRole("button", { name: /^Cardiac arrest/u });
    expect(screen.queryByRole("button", { name: /^Not possible with the connected/u })).toBeNull();
  });

  it("SX-64 keeps the group folded at every width: it does not open by itself for the chosen scenario", async () => {
    list({ models: ["monitor-d3"] });
    expect((await lockedToggle()).getAttribute("aria-expanded")).toBe("false");
  });
});
