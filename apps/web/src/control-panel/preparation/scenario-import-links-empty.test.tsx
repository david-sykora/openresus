import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { fileOf, renderImportSection } from "./import.test-support.js";

vi.mock("../../ui/repository-link.js", async (importOriginal) => {
  const original: Readonly<Record<string, unknown>> = await importOriginal();
  return { ...original, SOCIAL_LINKS: [{ id: "github", url: "" }] };
});

afterEach(() => {
  cleanup();
});

describe("SI-72 an empty repository address", () => {
  it("SI-72 hides the whole row of links, in every state of the block", async () => {
    renderImportSection({
      desktop: true,
      answer: () => ({
        status: 200,
        body: {
          status: "invalid",
          problems: [{ code: "unknownPhase", path: "phases.0", params: { to: "x" } }],
          more: 0,
        },
      }),
    });
    fireEvent.click(screen.getAllByRole("radio")[1] ?? document.body);
    await screen.findByRole("region", { name: "Custom scenario" });
    expect(screen.queryByTestId("scenario-import-links")).toBeNull();

    const input = screen.getByTestId("scenario-import-input");
    Object.defineProperty(input, "files", {
      configurable: true,
      value: { length: 1, item: () => fileOf("broken.yaml", "x") },
    });
    fireEvent.change(input);
    await screen.findByRole("alert");

    expect(screen.queryByTestId("scenario-import-links")).toBeNull();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Choose another file" })).toBeTruthy();
  });
});
