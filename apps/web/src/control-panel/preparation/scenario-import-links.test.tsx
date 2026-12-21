import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { SUMMARY } from "../scenario/scenario.test-support.js";
import { fileOf, renderImportSection } from "./import.test-support.js";

import type { ImportRenderOptions, PostAnswer } from "./import.test-support.js";

afterEach(() => {
  cleanup();
});

const REPOSITORY = "https://github.com/david-sykora/openresus";
const FORMAT = `${REPOSITORY}/blob/main/docs/scenarios/format.md`;
const PROMPT = `${FORMAT}#generate-a-scenario-with-a-language-model`;
const PATTERNS = `${REPOSITORY}/tree/main/scenarios`;

const INVALID: PostAnswer = {
  status: 200,
  body: {
    status: "invalid",
    problems: [{ code: "unknownPhase", path: "phases.0.transitions.0.to", params: { to: "x" } }],
    more: 0,
  },
};

/** Opens the list: "Scenario" is chosen with nothing picked. */
function openList(options: ImportRenderOptions = {}): ReturnType<typeof renderImportSection> {
  const rendered = renderImportSection(options);
  fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
  return rendered;
}

/** Hands a file to the hidden input, as the file dialog does. */
function choose(file: File): void {
  const input = screen.getByTestId("scenario-import-input");
  Object.defineProperty(input, "files", {
    configurable: true,
    value: { length: 1, item: (index: number) => (index === 0 ? file : null) },
  });
  fireEvent.change(input);
}

async function blockOf(): Promise<HTMLElement> {
  return screen.findByRole("region", { name: "Custom scenario" });
}

/** The three links of the block, by the order of the row. */
function linksOf(block: HTMLElement): readonly HTMLAnchorElement[] {
  return within(block).getAllByRole<HTMLAnchorElement>("link");
}

describe("SI-71 the links under the upload", () => {
  it("SI-71 shows three text links to the format page, the built-in scenarios and the prompt", async () => {
    openList();
    const block = await blockOf();

    const links = linksOf(block);

    expect(links.map((link) => link.textContent)).toEqual([
      "File format",
      "Built-in scenarios as patterns",
      "Prompt for a language model",
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([FORMAT, PATTERNS, PROMPT]);
  });

  it("SI-71 the row stands under the upload button on a phone", async () => {
    openList();
    const block = await blockOf();
    const button = within(block).getByRole("button", { name: "Upload a .yaml file" });

    expect(button.compareDocumentPosition(linksOf(block)[0] as HTMLElement)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("SI-71 from --split the row stands under the drop area and outside it", async () => {
    openList({ desktop: true });
    const area = await screen.findByTestId("scenario-import-drop");
    const row = screen.getByTestId("scenario-import-links");

    expect(area.contains(row)).toBe(false);
    expect(area.compareDocumentPosition(row)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(within(area).queryAllByRole("link")).toHaveLength(0);
    expect(within(row).getAllByRole("link")).toHaveLength(3);
  });

  it("SI-71 stays while a file is uploaded", async () => {
    let release: (answer: PostAnswer) => void = () => undefined;
    const pending = new Promise<PostAnswer>((resolve) => {
      release = resolve;
    });
    openList({ answer: () => pending });
    const block = await blockOf();
    choose(fileOf("my-case.yaml", "x"));
    await screen.findByRole("button", { name: "Uploading…" });

    expect(linksOf(block)).toHaveLength(3);
    release(INVALID);
    await screen.findByRole("alert");
  });

  it("SI-71 stays after a file with problems, on a phone and from --split", async () => {
    for (const desktop of [false, true]) {
      openList({ desktop, answer: () => INVALID });
      const block = await blockOf();
      choose(fileOf("broken.yaml", "x"));
      await screen.findByRole("alert");

      expect(linksOf(block)).toHaveLength(3);
      cleanup();
    }
  });

  it("SI-71 stays after a refused file", async () => {
    openList({
      answer: () => ({ status: 409, body: { error: "conflict", message: "wrongPhase" } }),
    });
    const block = await blockOf();
    choose(fileOf("my-case.yaml", "x"));
    await screen.findByRole("alert");

    expect(linksOf(block)).toHaveLength(3);
  });

  it("SI-71 is not shown once the run started, because the block is not", async () => {
    renderImportSection({ client: { startedAtMs: 1_000, scenario: SUMMARY } });

    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Custom scenario" })).toBeNull();
    });
    expect(screen.queryByTestId("scenario-import-links")).toBeNull();
    expect(screen.queryByRole("link", { name: "File format" })).toBeNull();
  });
});

describe("SI-73 the links as controls", () => {
  it("SI-73 opens each link in a new tab without giving the page to the opened one, and the accessible name is the text", async () => {
    openList();
    const block = await blockOf();

    for (const link of linksOf(block)) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("rel")).toBe("noopener noreferrer");
      expect(link.getAttribute("aria-label")).toBeNull();
      expect(within(block).getByRole("link", { name: link.textContent })).toBe(link);
    }
  });

  it("SI-73 the links come after the upload button in the order of the Tab key", async () => {
    openList();
    const block = await blockOf();
    const order = Array.from(block.querySelectorAll<HTMLElement>("button, a[href], input")).filter(
      (element) => !(element instanceof HTMLInputElement),
    );

    expect(order.map((element) => element.tagName)).toEqual(["BUTTON", "A", "A", "A"]);
  });
});

describe("SI-74 the texts of the links", () => {
  it.each([
    ["en", ["File format", "Built-in scenarios as patterns", "Prompt for a language model"]],
    ["cs", ["Formát souboru", "Vestavěné scénáře jako vzor", "Prompt pro jazykový model"]],
    ["uk", ["Формат файлу", "Вбудовані сценарії як зразок", "Промпт для мовної моделі"]],
  ] as const)("SI-74 the links read in %s", async (locale, texts) => {
    openList({ locale });
    const block = await screen.findByTestId("scenario-import-links");

    expect(
      within(block)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual([...texts]);
  });
});
