import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { Button } from "./Button.js";
import { ListRow } from "./ListRow.js";
import LIST_ROW from "./ListRow.module.css?raw";

afterEach(() => {
  cleanup();
});

const FOOTER_LABEL = "Back to automatic";

describe("ListRow", () => {
  it("shows icon, title, subtitle, value and actions", () => {
    const { container } = render(() => (
      <ListRow
        icon={<svg data-testid="icon" />}
        title="Monitor"
        subtitle="Connected"
        value="72"
        actions={<Button variant="quiet" label="Open" />}
      />
    ));
    expect(screen.getByText("Monitor")).toBeTruthy();
    expect(screen.getByText("Connected")).toBeTruthy();
    expect(screen.getByText("72")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open" })).toBeTruthy();
    expect(container.querySelector("[aria-hidden='true'] [data-testid='icon']")).not.toBeNull();
  });

  it("shows only the title when nothing else is given", () => {
    const { container } = render(() => <ListRow title="Only" />);
    expect(screen.getByText("Only")).toBeTruthy();
    expect(container.querySelectorAll("span")).toHaveLength(1);
  });
});

describe("ListRow tappable value and note", () => {
  it("makes the value a button with its own accessible name that reports the tap", () => {
    const onValueClick = vi.fn();
    render(() => (
      <ListRow
        title="HR"
        value="80"
        valueLabel="HR, type a value"
        onValueClick={onValueClick}
        valueNote="above the rhythm range (max 100)"
        valueNoteTone="warn"
      />
    ));
    fireEvent.click(screen.getByRole("button", { name: "HR, type a value" }));
    expect(onValueClick).toHaveBeenCalledTimes(1);
    const note = screen.getByText("above the rhythm range (max 100)");
    expect(note.getAttribute("data-tone")).toBe("warn");
  });

  it("puts a footer under the whole row, inside its box", () => {
    render(() => (
      <ListRow
        title="Heart rate"
        value="124"
        footer={<button type="button">{FOOTER_LABEL}</button>}
      />
    ));
    const row = screen.getByText("Heart rate").closest("div[class*='row']");
    expect(row?.contains(screen.getByRole("button", { name: FOOTER_LABEL }))).toBe(true);
  });

  it("keeps the value plain text without a handler and disables the button when asked", () => {
    const { unmount } = render(() => <ListRow title="HR" value="80" />);
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    const onValueClick = vi.fn();
    render(() => <ListRow title="HR" value="80" onValueClick={onValueClick} valueDisabled />);
    const button = screen.getByRole("button", { name: "80" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button);
    expect(onValueClick).not.toHaveBeenCalled();
  });

  it("sizes the value button to --control-md and warns in --color-warn", () => {
    expect(declarationsOf(LIST_ROW, ".valueButton").get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(LIST_ROW, '.note[data-tone="warn"]').get("color")).toBe(
      "var(--color-warn)",
    );
  });
});

describe("ListRow look", () => {
  it("colours the title and the subtitle by tone", () => {
    for (const tone of ["ok", "warn", "danger", "accent"]) {
      const row = declarationsOf(LIST_ROW, `.row[data-tone="${tone}"]`);
      expect(row.get("--row-title")).toBe(`var(--color-${tone})`);
      expect(row.get("--row-subtitle")).toBe(`var(--color-${tone})`);
    }
    expect(declarationsOf(LIST_ROW, ".title").get("color")).toBe("var(--row-title)");
    expect(declarationsOf(LIST_ROW, ".subtitle").get("color")).toBe("var(--row-subtitle)");
  });

  it("sets the mono value at 1.6 rem and the row at --control-md, --radius-sm and a hairline", () => {
    const value = declarationsOf(LIST_ROW, ".value");
    expect(value.get("font-family")).toBe("var(--font-mono)");
    expect(value.get("font-size")).toBe("1.6rem");
    const row = declarationsOf(LIST_ROW, ".row");
    expect(row.get("min-height")).toBe("var(--control-md)");
    expect(row.get("border-radius")).toBe("var(--radius-sm)");
    expect(row.get("border")).toBe("var(--border-width) solid var(--color-line)");
  });
});
