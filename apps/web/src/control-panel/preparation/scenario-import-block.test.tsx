import { cleanup, fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { MAX_SCENARIO_IMPORT_BYTES } from "@openresus/protocol";

import { SUMMARY } from "../scenario/scenario.test-support.js";
import { fileOf, renderImportSection } from "./import.test-support.js";

import type { ImportRenderOptions, PostAnswer } from "./import.test-support.js";

afterEach(() => {
  cleanup();
});

const ID = "import-0a1b2c3d";

/** The answer of a file that was imported. */
function importedAnswer(): PostAnswer {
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

/** The answer of a file with problems. */
function invalidAnswer(count: number, more = 0): PostAnswer {
  return {
    status: 200,
    body: {
      status: "invalid",
      problems: Array.from({ length: count }, (_value, index) => ({
        code: "unknownPhase",
        path: `phases.${String(index)}.transitions.0.to`,
        params: { to: `phase-${String(index)}` },
      })),
      more,
    },
  };
}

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

const SPLIT = { desktop: true } as const;

describe("SI-60 the block Custom scenario at the end of the list", () => {
  it("SI-60 stands after the category cards with a heading, the hint and the upload button, and offers .yaml and .yml", async () => {
    openList();
    const block = await blockOf();
    expect(within(block).getByRole("heading", { level: 3, name: "Custom scenario" })).toBeTruthy();
    expect(
      within(block).getByText(
        "Upload a YAML file in the same format as the built-in scenarios. It applies to this training only.",
      ),
    ).toBeTruthy();
    expect(within(block).getByRole("button", { name: "Upload a .yaml file" })).toBeTruthy();
    expect(screen.getByTestId("scenario-import-input").getAttribute("accept")).toBe(".yaml,.yml");
    const lastCard = screen.getByRole("button", { name: /Cardiac arrest/u });
    expect(lastCard.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("SI-60 renders no link: neither sample files nor the format guide", async () => {
    openList();
    const block = await blockOf();
    expect(block.querySelectorAll("a")).toHaveLength(0);
    expect(screen.queryByText(/sample/iu)).toBeNull();
    expect(screen.queryByText(/format guide/iu)).toBeNull();
  });

  it("SI-60 opens the file dialog from the button and is not shown once the run started", async () => {
    openList();
    await blockOf();
    const input = screen.getByTestId("scenario-import-input");
    let opened = 0;
    input.addEventListener("click", () => {
      opened += 1;
    });
    fireEvent.click(screen.getByRole("button", { name: "Upload a .yaml file" }));
    expect(opened).toBe(1);
    cleanup();
    renderImportSection({ client: { startedAtMs: 1_000, scenario: SUMMARY } });
    expect(screen.queryByRole("region", { name: "Custom scenario" })).toBeNull();
  });
});

describe("SI-61 the drop area from --split", () => {
  it("SI-61 draws a drop area with the icon, the bold text, 'or' and the button from --split", async () => {
    openList(SPLIT);
    const area = await screen.findByTestId("scenario-import-drop");
    expect(within(area).getByText("Drop a .yaml file here")).toBeTruthy();
    expect(within(area).getByText("or")).toBeTruthy();
    const button = within(area).getByRole("button", { name: "Choose a file" });
    // The button of the drop area has no icon of its own, so its label is not pushed aside (the area has the 28 px one).
    expect(button.querySelector("svg")).toBeNull();
    expect(area.querySelector("svg[data-icon='upload']")?.getAttribute("width")).toBe("28");
    expect(within(area).getByText(/Upload a YAML file in the same format/u)).toBeTruthy();
  });

  it("SI-61 draws no drop area below --split", async () => {
    openList();
    await blockOf();
    expect(screen.queryByTestId("scenario-import-drop")).toBeNull();
    expect(screen.queryByText("Drop a .yaml file here")).toBeNull();
  });

  it("SI-61 the border is solid while a file is dragged over the area and dashed again after it leaves", async () => {
    openList(SPLIT);
    const area = await screen.findByTestId("scenario-import-drop");
    expect(area.hasAttribute("data-over")).toBe(false);
    fireEvent.dragEnter(area);
    expect(area.hasAttribute("data-over")).toBe(true);
    fireEvent.dragLeave(area);
    expect(area.hasAttribute("data-over")).toBe(false);
  });

  it("SI-61 a drop takes the first file and a drop with no file does nothing", async () => {
    const { posts } = openList({ ...SPLIT, answer: () => importedAnswer() });
    const area = await screen.findByTestId("scenario-import-drop");
    fireEvent.drop(area, { dataTransfer: { files: { item: () => null, length: 0 } } });
    expect(posts).toHaveLength(0);
    const dropped = [fileOf("first.yaml", "title: one"), fileOf("second.yaml", "title: two")];
    fireEvent.drop(area, {
      dataTransfer: { files: { item: (index: number) => dropped.at(index) ?? null, length: 2 } },
    });
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    expect(posts[0]?.body).toEqual({ fileName: "first.yaml", source: "title: one" });
  });
});

describe("SI-62 reading and sending the file", () => {
  it("SI-62 sends the text and the file name with the token in the header to the route of the session", async () => {
    const { posts } = openList({ answer: () => importedAnswer() });
    await blockOf();
    choose(fileOf("my-case.yaml", "id: x\n"));
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    const [call] = posts;
    expect(call?.path).toMatch(/^\/api\/sessions\/[^/]+\/scenario-import$/u);
    expect(call?.body).toEqual({ fileName: "my-case.yaml", source: "id: x\n" });
    expect(call?.headers["Authorization"]).toBe(`Bearer ${"T".repeat(43)}`);
  });

  it("SI-62 refuses a file over 256 KiB without a request and accepts one of exactly 256 KiB", async () => {
    const { posts } = openList({ answer: () => importedAnswer() });
    await blockOf();
    choose(fileOf("big.yaml", "x", MAX_SCENARIO_IMPORT_BYTES + 1));
    expect(await screen.findByText("The file is larger than 256 KiB.")).toBeTruthy();
    expect(posts).toHaveLength(0);
    choose(fileOf("limit.yaml", "x", MAX_SCENARIO_IMPORT_BYTES));
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
  });

  it("SI-62 shows the button busy with 'Uploading…' and greys the rows and both mode options while the request is in flight", async () => {
    let release: (answer: PostAnswer) => void = () => undefined;
    const pending = new Promise<PostAnswer>((resolve) => {
      release = resolve;
    });
    openList({ answer: () => pending });
    await blockOf();
    choose(fileOf("my-case.yaml", "x"));
    const busy = await screen.findByRole<HTMLButtonElement>("button", { name: "Uploading…" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect(busy.disabled).toBe(true);
    for (const radio of screen.getAllByRole<HTMLButtonElement>("radio")) {
      expect(radio.disabled).toBe(true);
    }
    expect(
      screen.getByRole<HTMLButtonElement>("button", { name: /Cardiac arrest/u }).disabled,
    ).toBe(false);
    release(importedAnswer());
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Uploading…" })).toBeNull();
    });
  });

  it("SI-62 sends one request at a time", async () => {
    let release: (answer: PostAnswer) => void = () => undefined;
    const pending = new Promise<PostAnswer>((resolve) => {
      release = resolve;
    });
    const { posts } = openList({ answer: () => pending });
    await blockOf();
    choose(fileOf("one.yaml", "x"));
    await waitFor(() => {
      expect(posts).toHaveLength(1);
    });
    choose(fileOf("two.yaml", "y"));
    await Promise.resolve();
    expect(posts).toHaveLength(1);
    release(importedAnswer());
  });
});

describe("SI-65 a file with problems", () => {
  it("SI-65 replaces the hint with an alert that takes the focus, names the file and the number of errors and lists the problems with their paths", async () => {
    openList({ answer: () => invalidAnswer(2) });
    await blockOf();
    choose(fileOf("broken.yaml", "x"));
    const alert = await screen.findByRole("alert");
    await waitFor(() => {
      expect(document.activeElement).toBe(alert);
    });
    expect(within(alert).getByText("The file cannot be used")).toBeTruthy();
    expect(
      within(alert).getByText(
        "broken.yaml has 2 errors. Fix them in the file and upload it again. The chosen scenario has not changed.",
      ),
    ).toBeTruthy();
    const items = within(alert).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toContain(
      "Phase 1, transition 1: the transition leads to the phase “phase-0”, which is not in the file",
    );
    expect(items[0]?.textContent).toContain("phases.0.transitions.0.to");
    expect(screen.queryByText(/Upload a YAML file in the same format/u)).toBeNull();
  });

  it("SI-65 the button 'Choose another file' replaces 'Upload a .yaml file' and opens the dialog", async () => {
    openList({ answer: () => invalidAnswer(1) });
    await blockOf();
    choose(fileOf("broken.yaml", "x"));
    const alert = await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Upload a .yaml file" })).toBeNull();
    expect(within(alert).getByRole("button", { name: "Choose another file" })).toBeTruthy();
    expect(within(alert).getByText(/broken\.yaml has 1 error\. Fix it in the file/u)).toBeTruthy();
  });

  it("SI-65 lists at most 10 problems and counts the rest with 'and n more'", async () => {
    openList({ answer: () => invalidAnswer(20, 5) });
    await blockOf();
    choose(fileOf("big.yaml", "x"));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getAllByRole("listitem")).toHaveLength(10);
    expect(within(alert).getByText(/big\.yaml has 25 errors/u)).toBeTruthy();
    expect(within(alert).getByText("and 15 more")).toBeTruthy();
  });

  it("SI-65 shows no 'and n more' for exactly 10 problems", async () => {
    openList({ answer: () => invalidAnswer(10) });
    await blockOf();
    choose(fileOf("ten.yaml", "x"));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getAllByRole("listitem")).toHaveLength(10);
    expect(within(alert).queryByText(/more$/u)).toBeNull();
  });

  it("SI-65 the alert stays until the next upload and is gone when the list is left", async () => {
    openList({ answer: () => invalidAnswer(1) });
    await blockOf();
    choose(fileOf("broken.yaml", "x"));
    await screen.findByRole("alert");
    fireEvent.click(screen.getAllByRole("radio")[0] ?? document.body);
    fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
    await blockOf();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("SI-65 shows the alert inside the drop area from --split, with the button 'Choose another file'", async () => {
    openList({ ...SPLIT, answer: () => invalidAnswer(1) });
    await screen.findByTestId("scenario-import-drop");
    choose(fileOf("broken.yaml", "x"));
    const alert = await screen.findByRole("alert");
    const area = screen.getByTestId("scenario-import-drop");
    expect(area.contains(alert)).toBe(true);
    expect(within(area).getAllByRole("button", { name: "Choose another file" })).toHaveLength(1);
  });

  it("SI-65 a YAML problem names the line and the column and has no path", async () => {
    const answer: PostAnswer = {
      status: 200,
      body: {
        status: "invalid",
        problems: [
          { code: "yaml", path: "", params: { yamlCode: "BAD_INDENT" }, line: 3, column: 5 },
        ],
        more: 0,
      },
    };
    openList({ answer: () => answer });
    await blockOf();
    choose(fileOf("bad.yaml", "x"));
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Line 3, column 5: the file is not valid YAML.")).toBeTruthy();
  });
});

describe("SI-66 a refusal or an unreadable file", () => {
  async function refused(answer: PostAnswer, models: readonly string[] = []): Promise<HTMLElement> {
    openList({ answer: () => answer, models });
    await blockOf();
    choose(fileOf("my-case.yaml", "x"));
    return screen.findByRole("alert");
  }

  it("SI-66 says in words that a scenario can be chosen only before the run starts, and keeps the normal button", async () => {
    const alert = await refused({
      status: 409,
      body: { error: "conflict", message: "wrongPhase" },
    });
    expect(alert.textContent).toBe("A scenario can be chosen only before the run starts.");
    expect(screen.getByRole("button", { name: "Upload a .yaml file" })).toBeTruthy();
  });

  it("SI-66 names the connected models when no monitor can run the file", async () => {
    const alert = await refused(
      { status: 409, body: { error: "conflict", message: "unsupportedMonitor" } },
      ["monitor-c3"],
    );
    expect(alert.textContent).toMatch(
      /^The scenario from this file cannot run with the connected .+\.$/u,
    );
  });

  it("SI-66 says that the training has ended", async () => {
    const alert = await refused({ status: 410, body: { error: "sessionEnded" } });
    expect(alert.textContent).toBe("The training has ended, the file cannot be uploaded.");
  });

  it("SI-66 says that the panel is not connected when the network fails", async () => {
    const alert = await refused({ network: true });
    expect(alert.textContent).toBe("The panel is not connected to the server.");
  });

  it("SI-66 gives the generic refusal for another error and for an answer that is no JSON", async () => {
    expect((await refused({ status: 500, body: { error: "internal" } })).textContent).toBe(
      "The training refused the change.",
    );
    cleanup();
    expect((await refused({ status: 502, body: "<html>" })).textContent).toBe(
      "The training refused the change.",
    );
  });

  it("SI-66 says the file could not be read when the browser fails to read it", async () => {
    openList({ answer: () => importedAnswer() });
    await blockOf();
    const file = fileOf("gone.yaml", "x");
    Object.defineProperty(file, "text", { value: () => Promise.reject(new Error("unreadable")) });
    choose(file);
    expect((await screen.findByRole("alert")).textContent).toBe("The file could not be read.");
  });
});
