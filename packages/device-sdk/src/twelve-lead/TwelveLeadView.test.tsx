import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { fixtureRecords } from "./fixture-records.js";
import { TwelveLeadView } from "./TwelveLeadView.js";

import type { TwelveLeadOpenRequest } from "../contract/contract-types.js";
import type { TwelveLeadEntry } from "./RecordsButton.js";

const [FIRST, SECOND] = fixtureRecords();
if (FIRST === undefined || SECOND === undefined) {
  throw new Error("The fixture has no records");
}
const FIRST_ENTRY: TwelveLeadEntry = { record: FIRST, number: 1 };
const SECOND_ENTRY: TwelveLeadEntry = { record: SECOND, number: 2 };
const translator = createTranslator({ locale: "en", catalogues });

/** An inert `ResizeObserver` for the overlay `FixedStage`: jsdom has none and no size is observed here. */
class InertResizeObserver implements ResizeObserver {
  observe(): void {
    // The overlay stage keeps its initial size in these tests.
  }

  unobserve(): void {
    // Not used by FixedStage.
  }

  disconnect(): void {
    // Nothing is observed.
  }
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", InertResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** What a test changes after the view is mounted. */
interface Controls {
  readonly setEntries: (entries: readonly TwelveLeadEntry[]) => void;
  readonly request: (request: TwelveLeadOpenRequest | undefined) => void;
}

/** What a test can set when it renders the view. */
interface ViewOptions {
  readonly initialListOpen?: boolean;
  readonly request?: TwelveLeadOpenRequest;
}

function renderView(entries: readonly TwelveLeadEntry[], options: ViewOptions = {}): Controls {
  const [list, setEntries] = createSignal(entries);
  const [openRequest, request] = createSignal<TwelveLeadOpenRequest | undefined>(options.request);
  render(() => (
    <TwelveLeadView
      entries={list()}
      openRequest={openRequest()}
      modelName="MonitorL15"
      translator={translator}
      {...(options.initialListOpen === undefined
        ? {}
        : { initialListOpen: options.initialListOpen })}
    />
  ));
  return { setEntries, request };
}

function sheetNumber(): string {
  return screen.getByRole("dialog").querySelector("tspan")?.textContent ?? "";
}

describe("12-lead view", () => {
  it("TL-11 shows nothing while the page has no record", () => {
    renderView([]);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("TL-11 opens the list from the button and a row opens the sheet and closes the list", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY]);
    expect(screen.queryByRole("list")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Records (2)" }));
    expect(screen.getByRole("list")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^#1 · / }));
    expect(sheetNumber()).toBe("12-lead ECG #1");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("TL-11 starts with the list open when asked to", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { initialListOpen: true });
    expect(screen.getByRole("list")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("TL-03 closes the sheet with the close button and gives the focus back to the records button", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { request: { recordId: SECOND.id, seq: 1 } });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Records (2)" }));
  });

  it("TL-03 closes the sheet with Escape and the list with Escape when no sheet is open", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { initialListOpen: true });
    fireEvent.keyDown(document, { key: "Enter" });
    expect(screen.getByRole("list")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("list")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Records (2)" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Records (2)" }));
    fireEvent.click(screen.getByRole("button", { name: /^#2 · / }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("TL-12 opens the requested record at once and closes the list", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], {
      initialListOpen: true,
      request: { recordId: FIRST.id, seq: 1 },
    });
    expect(sheetNumber()).toBe("12-lead ECG #1");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("TL-12 replaces the content of the open sheet by a later request: there is only one sheet", () => {
    const controls = renderView([FIRST_ENTRY, SECOND_ENTRY], {
      request: { recordId: FIRST.id, seq: 1 },
    });
    expect(sheetNumber()).toBe("12-lead ECG #1");
    controls.request({ recordId: SECOND.id, seq: 2 });
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(sheetNumber()).toBe("12-lead ECG #2");
  });

  it("TL-12 a new seq asks again for the same record after the sheet was closed", () => {
    const controls = renderView([FIRST_ENTRY, SECOND_ENTRY], {
      request: { recordId: FIRST.id, seq: 1 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    controls.request({ recordId: FIRST.id, seq: 2 });
    expect(sheetNumber()).toBe("12-lead ECG #1");
  });

  it("TL-12 does not open the sheet again for an equal request that arrives as a new object", () => {
    const controls = renderView([FIRST_ENTRY, SECOND_ENTRY], {
      request: { recordId: FIRST.id, seq: 1 },
    });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    controls.request({ recordId: FIRST.id, seq: 1 });
    expect(screen.queryByRole("dialog")).toBeNull();
    controls.request({ recordId: SECOND.id, seq: 1 });
    expect(sheetNumber()).toBe("12-lead ECG #2");
  });

  it("TL-12 does not open the sheet again for a request it has handled when the records change", () => {
    const controls = renderView([FIRST_ENTRY], { request: { recordId: FIRST.id, seq: 1 } });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    controls.setEntries([FIRST_ENTRY, SECOND_ENTRY]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("TL-12 waits for the record of a request that arrives before it", () => {
    const controls = renderView([FIRST_ENTRY], { request: { recordId: SECOND.id, seq: 1 } });
    expect(screen.queryByRole("dialog")).toBeNull();
    controls.setEntries([FIRST_ENTRY, SECOND_ENTRY]);
    expect(sheetNumber()).toBe("12-lead ECG #2");
  });

  it("TL-12 closes the sheet when its record is no longer on the page", () => {
    const controls = renderView([FIRST_ENTRY, SECOND_ENTRY], {
      request: { recordId: SECOND.id, seq: 1 },
    });
    controls.setEntries([FIRST_ENTRY]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("TL-03 dims the whole page with a scrim and draws the sheet in an overlay stage while the sheet is open", () => {
    renderView([FIRST_ENTRY], { request: { recordId: FIRST.id, seq: 1 } });
    const layer = screen.getByTestId("twelve-lead-view");
    expect(layer.children).toHaveLength(3);
    const [button, scrim, overlayHost] = Array.from(layer.children);
    expect(button).toBe(screen.getByRole("button", { name: "Records (1)" }));
    expect(scrim?.getAttribute("class")).toContain("scrim");
    expect(overlayHost?.querySelector("[data-testid='fixed-stage']")).not.toBeNull();
    // The scrim lies before the overlay stage, so the sheet is drawn above it.
    expect(
      (scrim?.compareDocumentPosition(overlayHost ?? layer) ?? 0) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(layer.children).toHaveLength(1);
  });

  it("TL-03 has no overlay stage while no record is open and a 1920 x 1080 one while it is", () => {
    renderView([FIRST_ENTRY], { initialListOpen: true });
    expect(screen.queryByTestId("fixed-stage")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^#1 · / }));
    const overlay = screen.getByTestId("fixed-stage");
    expect([overlay.style.width, overlay.style.height]).toEqual(["1920px", "1080px"]);
    expect(overlay.contains(screen.getByRole("dialog"))).toBe(true);
    // The button and the list stay outside the overlay stage, in CSS px of the host.
    expect(overlay.contains(screen.getByRole("button", { name: "Records (1)" }))).toBe(false);
  });

  it("TL-03 stops listening to the keyboard when it is unmounted", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { initialListOpen: true });
    cleanup();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("TL-12 leaves the sheet and the list open for an Escape that a device control already handled", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { initialListOpen: true });
    const device = document.createElement("button");
    device.addEventListener("keydown", (event) => {
      event.preventDefault();
    });
    document.body.append(device);
    fireEvent.keyDown(device, { key: "Escape" });
    expect(screen.getByRole("list")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^#1 · / }));
    fireEvent.keyDown(device, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeTruthy();
    device.remove();
  });

  it("UI-23 keeps Tab and Shift+Tab on the close button while the sheet is open", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { request: { recordId: FIRST.id, seq: 1 } });
    const close = screen.getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(close);
    expect(fireEvent.keyDown(close, { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(close);
    // Focus that left the sheet (a click on the scrim) comes back to it.
    close.blur();
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(document.activeElement).toBe(close);
  });

  it("UI-23 TL-12 brings the focus back to the close button when a device key under the scrim takes it after the sheet opened", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { request: { recordId: FIRST.id, seq: 1 } });
    const close = screen.getByRole("button", { name: "Close" });
    const device = document.createElement("button");
    document.body.append(device);
    // A pointer press on a device key: its handler opens the sheet, then the browser focuses the key.
    device.focus();
    expect(document.activeElement).toBe(close);
    device.remove();
  });

  it("UI-23 leaves the focus alone while no sheet is open", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { initialListOpen: true });
    const device = document.createElement("button");
    document.body.append(device);
    device.focus();
    expect(document.activeElement).toBe(device);
    device.remove();
  });

  it("UI-23 keeps Tab and Shift+Tab on the records button and the rows while the list is open", () => {
    renderView([FIRST_ENTRY, SECOND_ENTRY], { initialListOpen: true });
    const stops = [
      screen.getByRole("button", { name: "Records (2)" }),
      screen.getByRole("button", { name: /^#2 · / }),
      screen.getByRole("button", { name: /^#1 · / }),
    ];
    const names = (): string => stops.map((stop) => stop === document.activeElement).join(",");
    stops[0]?.focus();
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(names()).toBe("false,true,false");
    fireEvent.keyDown(document.body, { key: "Tab" });
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(names()).toBe("true,false,false");
    fireEvent.keyDown(document.body, { key: "Tab", shiftKey: true });
    expect(names()).toBe("false,false,true");
  });

  it("UI-23 leaves Tab alone while neither the list nor the sheet is open", () => {
    renderView([FIRST_ENTRY]);
    expect(fireEvent.keyDown(document.body, { key: "Tab" })).toBe(true);
  });
});
