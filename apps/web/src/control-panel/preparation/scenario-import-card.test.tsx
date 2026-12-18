import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { ScenarioIdSchema } from "@openresus/protocol";

import { SUMMARY } from "../scenario/scenario.test-support.js";
import { fileOf, importedEntry, renderImportSection } from "./import.test-support.js";

import type { ImportedScenarioEntry } from "../client/scenario-catalogue.js";
import type { ImportRenderOptions, ImportRendered, PostAnswer } from "./import.test-support.js";

afterEach(() => {
  cleanup();
});

const ID = "import-0a1b2c3d";
const OTHER = "import-1b2c3d4e";

/** The session state that follows an import: the training has this scenario. */
function chosen(id = ID): Readonly<Record<string, unknown>> {
  return { scenario: { ...SUMMARY, scenarioId: ScenarioIdSchema.parse(id) } };
}

/** The answer of a file that was imported. */
function imported(): PostAnswer {
  return {
    status: 200,
    body: {
      status: "imported",
      scenarioId: ID,
      fileName: "my-case.yaml",
      languages: ["cs"],
      warnings: [],
    },
  };
}

/** Renders the setup with an imported scenario chosen: the card of SI-63. */
function card(
  entry: ImportedScenarioEntry = importedEntry(ID),
  options: ImportRenderOptions = {},
): ImportRendered {
  return renderImportSection({ imports: [entry], client: chosen(), ...options });
}

async function cardOf(): Promise<HTMLElement> {
  return screen.findByRole("region", { name: "Chosen scenario · uploaded from a file" });
}

/** Hands a file to the hidden input of the page. */
function choose(file: File): void {
  const input = screen.getByTestId("scenario-import-input");
  Object.defineProperty(input, "files", {
    configurable: true,
    value: { length: 1, item: (index: number) => (index === 0 ? file : null) },
  });
  fireEvent.change(input);
}

describe("SI-63 the card of an imported scenario", () => {
  it("SI-63 shows the label, the title, the file name and 'Upload again', and the preview is open", async () => {
    card();
    const region = await cardOf();
    expect(within(region).getByRole("heading", { level: 3 }).textContent).toBe("ALS adult");
    const name = within(region).getByText("my-case.yaml");
    expect(name.getAttribute("title")).toBe("my-case.yaml");
    expect(name.hasAttribute("data-analytics-mask")).toBe(true);
    expect(within(region).getByRole("button", { name: "Upload again" })).toBeTruthy();
    expect(within(region).getByRole("button", { name: "Change" })).toBeTruthy();
    expect(
      within(region)
        .getByRole("button", { name: "Scenario preview" })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      within(region).getByRole("heading", { level: 4, name: /^Phases and transitions/u }),
    ).toBeTruthy();
  });

  it("SX-67 SI-63 shows no guideline label in the meta of an imported scenario", async () => {
    card();
    const region = await cardOf();
    expect(within(region).getByText(/^Male, \d+ years, \d+ kg · /u)).toBeTruthy();
    expect(region.textContent).not.toContain("ERC");
  });

  it("SI-63 shows the rates of the phases of the import in the preview", async () => {
    card();
    const region = await cardOf();
    const phases = await within(region).findByRole("region", { name: /^Phases and transitions/u });
    expect(phases.textContent).toMatch(/\d+\/min/u);
  });

  it("SI-63 the card of a built-in scenario keeps its own label and has no file row", async () => {
    renderImportSection({ client: chosen("als-adult") });
    const region = await screen.findByRole("region", { name: "Chosen scenario" });
    expect(within(region).queryByRole("button", { name: "Upload again" })).toBeNull();
    expect(within(region).queryByText("my-case.yaml")).toBeNull();
  });

  it("SI-63 replaces the list after an upload and takes the focus", async () => {
    const rendered = renderImportSection({
      client: { scenario: null },
      answer: (_call, imports) => {
        imports.set([importedEntry(ID)]);
        return imported();
      },
    });
    fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
    await screen.findByRole("region", { name: "Custom scenario" });
    choose(fileOf("my-case.yaml", "x"));
    await waitFor(() => {
      expect(rendered.posts).toHaveLength(1);
    });
    await waitFor(() => {
      expect(rendered.imports.refreshes()).toBe(1);
    });
    rendered.fake.setScenario({ ...SUMMARY, scenarioId: ScenarioIdSchema.parse(ID) });
    const region = await cardOf();
    await waitFor(() => {
      expect(document.activeElement).toBe(region);
    });
    expect(screen.queryByRole("region", { name: "Custom scenario" })).toBeNull();
  });

  it("SI-63 'Upload again' opens the file input and sends the next file", async () => {
    const { posts } = card(importedEntry(ID), { answer: () => imported() });
    const region = await cardOf();
    const input = screen.getByTestId("scenario-import-input");
    let opened = 0;
    input.addEventListener("click", () => {
      opened += 1;
    });
    fireEvent.click(within(region).getByRole("button", { name: "Upload again" }));
    expect(opened).toBe(1);
    choose(fileOf("again.yaml", "y"));
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]?.body).toEqual({ fileName: "again.yaml", source: "y" });
  });

  it("SI-65 SI-66 a file that 'Upload again' sent and that cannot be used is answered under the file row and the card stays", async () => {
    card(importedEntry(ID), {
      answer: (call) =>
        JSON.stringify(call.body).includes("broken")
          ? {
              status: 200,
              body: {
                status: "invalid",
                problems: [
                  { code: "unknownPhase", path: "phases.0.transitions.0.to", params: { to: "x" } },
                ],
                more: 0,
              },
            }
          : { status: 409, body: { error: "conflict", message: "wrongPhase" } },
    });
    const region = await cardOf();
    choose(fileOf("broken.yaml", "broken"));
    const alert = await within(region).findByRole("alert");
    expect(alert.textContent).toContain("broken.yaml has 1 error");
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
    expect(within(alert).getByRole("button", { name: "Choose another file" })).toBeTruthy();
    expect(within(region).getByRole("heading", { level: 3 }).textContent).toBe("ALS adult");
    choose(fileOf("ok.yaml", "fine"));
    const refused = await waitFor(() =>
      within(region).getByText("A scenario can be chosen only before the run starts."),
    );
    expect(refused.getAttribute("role") ?? refused.closest("[role]")?.getAttribute("role")).toBe(
      "alert",
    );
    expect(within(region).queryByText(/broken\.yaml has/u)).toBeNull();
  });

  it("SI-65 the problem under the file row is gone when the card is left with 'Change'", async () => {
    card(importedEntry(ID), {
      answer: () => ({ status: 410, body: { error: "sessionEnded" } }),
    });
    const region = await cardOf();
    choose(fileOf("a.yaml", "x"));
    await within(region).findByText("The training has ended, the file cannot be uploaded.");
    fireEvent.click(within(region).getByRole("button", { name: "Change" }));
    await screen.findByRole("region", { name: "Custom scenario" });
    expect(screen.queryByText("The training has ended, the file cannot be uploaded.")).toBeNull();
  });

  it("SI-63 shows 'Uploading…' on the file row while the file goes out", async () => {
    let release: (answer: PostAnswer) => void = () => undefined;
    const pending = new Promise<PostAnswer>((resolve) => {
      release = resolve;
    });
    card(importedEntry(ID), { answer: () => pending });
    await cardOf();
    choose(fileOf("again.yaml", "y"));
    const busy = await screen.findByRole<HTMLButtonElement>("button", { name: "Uploading…" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    release(imported());
  });

  it("SX-72 SI-63 after the run started the card keeps the file name and has no 'Upload again' and no 'Change'", async () => {
    card(importedEntry(ID), { client: { ...chosen(), startedAtMs: 1_000 } });
    const region = await cardOf();
    expect(within(region).getByText("my-case.yaml")).toBeTruthy();
    expect(within(region).queryByRole("button", { name: "Upload again" })).toBeNull();
    expect(within(region).queryByRole("button", { name: "Change" })).toBeNull();
  });

  it("SI-63 says the preview loads while the imports have not been read yet", async () => {
    renderImportSection({ client: chosen() });
    const region = await cardOf();
    expect(within(region).getByText("Loading the list…")).toBeTruthy();
    expect(screen.queryByText("The server does not know this scenario.")).toBeNull();
  });
});

describe("SI-64 what the preview of an imported scenario adds", () => {
  it("SI-64 says the languages of the file and which language the missing ones show (en)", async () => {
    card(importedEntry(ID, { languages: ["cs"] }));
    await cardOf();
    expect(
      screen.getByText(
        "Languages in the file: Czech. In English and Ukrainian the texts are shown in Czech.",
      ),
    ).toBeTruthy();
  });

  it("SI-64 says in Czech which languages the file has and which language the missing ones show", async () => {
    card(importedEntry(ID, { languages: ["cs"] }), { locale: "cs" });
    await screen.findByRole("region", { name: "Zvolený scénář · nahraný ze souboru" });
    expect(
      screen.getByText(
        "Jazyky v souboru: čeština. V angličtině a ukrajinštině se texty ukážou česky.",
      ),
    ).toBeTruthy();
  });

  it("SI-64 says it in Ukrainian", async () => {
    card(importedEntry(ID, { languages: ["cs"] }), { locale: "uk" });
    await screen.findByRole("region", { name: "Вибраний сценарій · завантажений із файлу" });
    expect(
      screen.getByText(
        "Мови у файлі: чеська. Тексти англійською і українською буде показано чеською.",
      ),
    ).toBeTruthy();
  });

  it("SI-64 a file with English only shows English and a file with Ukrainian only fills English from it", async () => {
    card(importedEntry(ID, { languages: ["en"] }));
    await cardOf();
    expect(
      screen.getByText(
        "Languages in the file: English. In Czech and Ukrainian the texts are shown in English.",
      ),
    ).toBeTruthy();
    cleanup();
    card(importedEntry(ID, { languages: ["uk"] }));
    await cardOf();
    expect(
      screen.getByText(
        "Languages in the file: Ukrainian. In English and Czech the texts are shown in Ukrainian.",
      ),
    ).toBeTruthy();
  });

  it("SI-64 says nothing about missing languages when the file has all three", async () => {
    card(importedEntry(ID, { languages: ["en", "cs", "uk"] }));
    await cardOf();
    expect(screen.getByText("Languages in the file: English, Czech, and Ukrainian.")).toBeTruthy();
  });

  it("SI-64 lists a warning of an unreachable phase and of a shadowed transition in a note with its title", async () => {
    card(
      importedEntry(ID, {
        warnings: [
          { code: "unreachablePhase", path: "phases.1", params: { id: "x" } },
          { code: "shadowedTransition", path: "phases.0.transitions.1", params: {} },
        ],
      }),
    );
    await cardOf();
    const note = screen.getByRole("note");
    expect(within(note).getByText("Warnings · the scenario can be run")).toBeTruthy();
    const items = within(note).getAllByRole("listitem");
    expect(items[0]?.textContent).toMatch(
      /^Phase 2 “.+” cannot be reached from the first phase\.$/u,
    );
    expect(items[1]?.textContent).toMatch(
      /^Phase 1 “.+”: transition 2 never applies, it comes after a transition without a condition\.$/u,
    );
  });

  it("SI-64 never shows deteriorationWithoutRecovery and shows no note without a warning", async () => {
    card(
      importedEntry(ID, {
        warnings: [{ code: "deteriorationWithoutRecovery", path: "phases.2", params: { id: "x" } }],
      }),
    );
    await cardOf();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("SI-64 ends with the muted line that only the format is checked", async () => {
    card();
    await cardOf();
    expect(
      screen.getByText(
        "OpenResus checks only the format of an uploaded scenario, not its clinical content.",
      ),
    ).toBeTruthy();
  });

  it("SI-64 SI-70 inserts the file name as text, not as HTML", async () => {
    card(importedEntry(ID, { fileName: "<img src=x onerror=alert(1)>.yaml" }));
    const region = await cardOf();
    expect(region.querySelector("img")).toBeNull();
    expect(within(region).getByText("<img src=x onerror=alert(1)>.yaml")).toBeTruthy();
  });
});

/** Opens the list of a training that has the imports and nothing chosen. */
function openList(options: ImportRenderOptions): ImportRendered {
  const rendered = renderImportSection({ client: { scenario: null }, ...options });
  fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
  return rendered;
}

describe("SI-67 the group Uploaded from a file", () => {
  it("SI-67 stands first in the list, open, with the count and a row per import, newest first", async () => {
    openList({ imports: [importedEntry(OTHER, { fileName: "b.yaml" }), importedEntry(ID)] });
    const toggle = await screen.findByRole("button", { name: /^Uploaded from a file/u });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.textContent).toContain("2 scenarios");
    const toggles = screen.getAllByRole("button", { expanded: true });
    expect(toggles[0]).toBe(toggle);
    expect(screen.getAllByRole("button", { name: /^ALS adult Choose$/u })).toHaveLength(2);
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect(names.findIndex((text) => text.startsWith("Uploaded from a file"))).toBeLessThan(
      names.findIndex((text) => text.startsWith("Cardiac arrest")),
    );
  });

  it("SI-67 has no group while the training has no import", async () => {
    openList({});
    await screen.findByRole("button", { name: /Cardiac arrest/u });
    expect(screen.queryByRole("button", { name: /^Uploaded from a file/u })).toBeNull();
  });

  it("SI-67 a tap sends selectScenario with the id and the chosen import says 'Chosen' after Change", async () => {
    const { fake } = openList({ imports: [importedEntry(ID)] });
    fireEvent.click(await screen.findByRole("button", { name: "ALS adult Choose" }));
    await waitFor(() => {
      expect(fake.commands).toEqual([{ type: "selectScenario", scenarioId: ID }]);
    });
    fake.setScenario({ ...SUMMARY, scenarioId: ScenarioIdSchema.parse(ID) });
    const region = await cardOf();
    fireEvent.click(within(region).getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("button", { name: "ALS adult Chosen" })).toBeTruthy();
  });

  it("SI-67 the search filters it like a category", async () => {
    openList({ imports: [importedEntry(ID)] });
    await screen.findByRole("button", { name: "ALS adult Choose" });
    fireEvent.input(screen.getByLabelText("Search scenarios"), { target: { value: "zzz" } });
    expect(screen.queryByRole("button", { name: /^Uploaded from a file/u })).toBeNull();
    expect(screen.getByText("No scenario matches.")).toBeTruthy();
    fireEvent.input(screen.getByLabelText("Search scenarios"), { target: { value: "adult" } });
    expect(await screen.findByRole("button", { name: "ALS adult Choose" })).toBeTruthy();
  });

  it("SI-67 an import that no connected monitor can run goes to the locked group", async () => {
    openList({ imports: [importedEntry(ID)], models: ["monitor-b8"] });
    await screen.findByRole("button", { name: /Cardiac arrest/u });
    expect(screen.queryByRole("button", { name: /^Uploaded from a file/u })).toBeNull();
    const locked = screen.getByRole("button", { name: /^Not possible with the connected/u });
    fireEvent.click(locked);
    expect(screen.getByText("ALS adult")).toBeTruthy();
  });

  it("SI-67 the group can be folded and unfolded", async () => {
    openList({ imports: [importedEntry(ID)] });
    const toggle = await screen.findByRole("button", { name: /^Uploaded from a file/u });
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "ALS adult Choose" })).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "ALS adult Choose" })).toBeTruthy();
  });
});
