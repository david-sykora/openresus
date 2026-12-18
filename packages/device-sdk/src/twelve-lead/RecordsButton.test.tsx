import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { ReportId } from "@openresus/protocol";

import { fixtureRecords } from "./fixture-records.js";
import { RecordsButton } from "./RecordsButton.js";

import type { TwelveLeadEntry } from "./RecordsButton.js";

const [FIRST, SECOND] = fixtureRecords();
if (FIRST === undefined || SECOND === undefined) {
  throw new Error("The fixture has no records");
}
const ENTRIES: readonly TwelveLeadEntry[] = [
  { record: FIRST, number: 1 },
  { record: SECOND, number: 2 },
];

const english = createTranslator({ locale: "en", catalogues });
const czech = createTranslator({ locale: "cs", catalogues });

afterEach(cleanup);

interface Rendered {
  readonly onToggle: () => void;
  readonly onOpenRecord: (id: ReportId) => void;
}

/** What a test can set when it renders the button. */
interface ButtonOptions {
  readonly open?: boolean;
  readonly czech?: boolean;
}

function renderButton(entries: readonly TwelveLeadEntry[], options: ButtonOptions = {}): Rendered {
  const onToggle = vi.fn<() => void>();
  const onOpenRecord = vi.fn<(id: ReportId) => void>();
  render(() => (
    <RecordsButton
      entries={entries}
      modelName="MonitorL15"
      translator={options.czech === true ? czech : english}
      open={options.open === true}
      onToggle={onToggle}
      onOpenRecord={onOpenRecord}
    />
  ));
  return { onToggle, onOpenRecord };
}

describe("records button", () => {
  it("TL-11 shows no button while the page has no record", () => {
    renderButton([]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("TL-11 shows the button with the number of records once the page has one", () => {
    renderButton([{ record: FIRST, number: 1 }]);
    expect(screen.getByRole("button", { name: "Records (1)" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("TL-11 TL-13 names the button in Czech", () => {
    renderButton(ENTRIES, { czech: true });
    expect(screen.getByRole("button", { name: "Záznamy (2)" })).toBeTruthy();
  });

  it("TL-11 asks to open or close the list when the button is pressed", () => {
    const { onToggle } = renderButton(ENTRIES);
    fireEvent.click(screen.getByRole("button", { name: "Records (2)" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("TL-11 lists the newest record first with its number, acquisition time and the model name", () => {
    renderButton(ENTRIES, { open: true });
    const list = screen.getByRole("list", { name: "12-lead records" });
    expect(Array.from(list.querySelectorAll("button")).map((row) => row.textContent)).toEqual([
      "#2 · 09:46:51 · MonitorL15",
      "#1 · 09:41:07 · MonitorL15",
    ]);
    expect(screen.getByRole("button", { name: "Records (2)" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
  });

  it("TL-11 TL-13 titles the list in Czech", () => {
    renderButton(ENTRIES, { open: true, czech: true });
    expect(screen.getByRole("list", { name: "Záznamy 12svodového EKG" })).toBeTruthy();
  });

  it("TL-11 keeps the list closed until it is asked to open", () => {
    renderButton(ENTRIES);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("TL-12 asks the owner to open the record of the row that is pressed", () => {
    const { onOpenRecord } = renderButton(ENTRIES, { open: true });
    fireEvent.click(screen.getByRole("button", { name: /^#1 · / }));
    expect(onOpenRecord).toHaveBeenCalledWith(FIRST.id);
    fireEvent.click(screen.getByRole("button", { name: /^#2 · / }));
    expect(onOpenRecord).toHaveBeenLastCalledWith(SECOND.id);
  });

  it("TL-11 follows the records the page gets: a new record raises the count and goes to the top", () => {
    const [entries, setEntries] = createSignal<readonly TwelveLeadEntry[]>([
      { record: FIRST, number: 1 },
    ]);
    render(() => (
      <RecordsButton
        entries={entries()}
        modelName="MonitorL15"
        translator={english}
        open
        onToggle={(): void => undefined}
        onOpenRecord={(): void => undefined}
      />
    ));
    expect(screen.getAllByRole("button")).toHaveLength(2);
    setEntries(ENTRIES);
    expect(screen.getByRole("button", { name: "Records (2)" })).toBeTruthy();
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Records (2)",
      "#2 · 09:46:51 · MonitorL15",
      "#1 · 09:41:07 · MonitorL15",
    ]);
  });

  it("TL-11 gives the owner the button element", () => {
    const refs: HTMLButtonElement[] = [];
    render(() => (
      <RecordsButton
        entries={ENTRIES}
        modelName="MonitorL15"
        translator={english}
        open={false}
        onToggle={(): void => undefined}
        onOpenRecord={(): void => undefined}
        buttonRef={(element) => {
          refs.push(element);
        }}
      />
    ));
    expect(refs).toEqual([screen.getByRole("button", { name: "Records (2)" })]);
  });
});
