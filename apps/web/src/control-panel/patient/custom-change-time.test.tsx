import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { createSignal, untrack } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext } from "../../i18n/translator-context.js";
import { ChangeTimeSelect } from "./ChangeTimeSelect.js";

import type { ChangeTimeMs } from "./change-time.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

/** Props of {@link Harness}. */
interface HarnessProps {
  readonly start: ChangeTimeMs;
  readonly onChange: (value: ChangeTimeMs) => void;
  readonly disabled?: boolean;
}

const Harness: Component<HarnessProps> = (props) => {
  const translator = createTranslator({ locale: "en", catalogues });
  const [value, setValue] = createSignal(untrack(() => props.start));
  return (
    <TranslatorContext.Provider value={translator}>
      <ChangeTimeSelect
        changeTime={value()}
        disabled={props.disabled === true}
        onChangeTime={(next) => {
          setValue(next);
          props.onChange(next);
        }}
      />
    </TranslatorContext.Provider>
  );
};

function select(): HTMLSelectElement {
  const found = screen.getByRole("combobox", { name: "Change over" });
  if (!(found instanceof HTMLSelectElement)) {
    throw new Error("expected a select");
  }
  return found;
}

/** The labels of the options, in order. */
function labels(): readonly (string | null)[] {
  return [...select().options].map((option) => option.textContent);
}

/** The label of the chosen option. */
function shown(): string | null {
  return select().selectedOptions[0]?.textContent ?? null;
}

function openCustom(): HTMLElement {
  fireEvent.change(select(), { target: { value: "custom" } });
  return screen.getByRole("dialog", { name: "Custom change duration" });
}

function press(dialog: HTMLElement, group: string, button: string, times = 1): void {
  const stepper = within(dialog).getByRole("group", { name: group });
  for (let count = 0; count < times; count += 1) {
    fireEvent.click(within(stepper).getByRole("button", { name: button }));
  }
}

describe("custom change time", () => {
  it("MX-39 MD-05 lists immediate, 30 s, 1 min, 2 min and Custom… and shows the preset in force", () => {
    render(() => <Harness start={30_000} onChange={vi.fn()} />);
    expect(labels()).toEqual(["Immediate", "30 s", "1 min", "2 min", "Custom…"]);
    expect(shown()).toBe("30 s");
  });

  it("MX-39 MD-05 sends the chosen minutes and seconds and shows them with a pencil", () => {
    const onChange = vi.fn();
    render(() => <Harness start={0} onChange={onChange} />);
    const dialog = openCustom();
    press(dialog, "min", "Increase");
    press(dialog, "s", "Increase", 7);
    fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(onChange).toHaveBeenCalledWith(95_000);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(shown()).toBe("1:35 ✎");
    expect(labels()).toEqual(["Immediate", "30 s", "1 min", "2 min", "1:35 ✎", "Custom…"]);
  });

  it("MX-39 MD-05 sends a typed number of minutes when OK is pressed without Enter", () => {
    const onChange = vi.fn();
    render(() => <Harness start={0} onChange={onChange} />);
    const dialog = openCustom();
    const minutes = within(dialog).getByRole("group", { name: "min" });
    fireEvent.click(within(minutes).getByRole("button", { name: "Value 0" }));
    fireEvent.input(within(minutes).getByRole("textbox", { name: "Type a value" }), {
      target: { value: "5" },
    });
    const ok = within(dialog).getByRole("button", { name: "OK" });
    // Pressing OK takes the focus from the field before the click.
    ok.focus();
    fireEvent.click(ok);
    expect(onChange).toHaveBeenCalledWith(300_000);
  });

  it("MX-39 MD-05 reads whole minutes without seconds and pads the seconds", () => {
    const first = render(() => <Harness start={300_000} onChange={vi.fn()} />);
    expect(shown()).toBe("5 min ✎");
    first.unmount();
    render(() => <Harness start={45_000} onChange={vi.fn()} />);
    expect(shown()).toBe("0:45 ✎");
  });

  it("MX-39 MD-05 opens again with Custom…, seeded with the custom value in force", () => {
    render(() => <Harness start={95_000} onChange={vi.fn()} />);
    const dialog = openCustom();
    expect(within(dialog).getByRole("button", { name: "Value 1" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Value 35" })).toBeTruthy();
  });

  it("MX-39 MD-05 keeps the previous choice shown while the dialog is open, on Cancel and on Escape", () => {
    const onChange = vi.fn();
    render(() => <Harness start={120_000} onChange={onChange} />);
    const dialog = openCustom();
    expect(shown()).toBe("2 min");
    press(dialog, "min", "Increase");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    openCustom();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    expect(shown()).toBe("2 min");
  });

  it("MD-05 stops the seconds at 55 and moves them in steps of 5", () => {
    render(() => <Harness start={55_000} onChange={vi.fn()} />);
    const dialog = openCustom();
    const seconds = within(dialog).getByRole("group", { name: "s" });
    expect(within(seconds).getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(
      true,
    );
    press(dialog, "s", "Decrease");
    expect(within(dialog).getByRole("button", { name: "Value 50" })).toBeTruthy();
  });

  it("MD-05 allows 60:00 as the longest time and then only 0 seconds", () => {
    const onChange = vi.fn();
    render(() => <Harness start={3_595_000} onChange={onChange} />);
    const dialog = openCustom();
    press(dialog, "min", "Increase");
    const seconds = within(dialog).getByRole("group", { name: "s" });
    expect(within(seconds).getByRole("button", { name: "Value 0" })).toBeTruthy();
    expect(within(seconds).getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(
      true,
    );
    const minutes = within(dialog).getByRole("group", { name: "min" });
    expect(within(minutes).getByRole("button", { name: "Increase" }).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(onChange).toHaveBeenCalledWith(3_600_000);
    expect(shown()).toBe("60 min ✎");
  });

  it("MD-05 selects the preset when the custom dialog chooses a preset's duration", () => {
    const onChange = vi.fn();
    render(() => <Harness start={0} onChange={onChange} />);
    const dialog = openCustom();
    press(dialog, "s", "Increase", 6);
    fireEvent.click(within(dialog).getByRole("button", { name: "OK" }));
    expect(onChange).toHaveBeenCalledWith(30_000);
    expect(shown()).toBe("30 s");
    expect(labels()).toEqual(["Immediate", "30 s", "1 min", "2 min", "Custom…"]);
  });

  it("MD-05 may confirm an unchanged value", () => {
    const onChange = vi.fn();
    render(() => <Harness start={95_000} onChange={onChange} />);
    const dialog = openCustom();
    const ok = within(dialog).getByRole("button", { name: "OK" });
    expect(ok.hasAttribute("disabled")).toBe(false);
    fireEvent.click(ok);
    expect(onChange).toHaveBeenCalledWith(95_000);
  });

  it("MX-39 MD-05 selecting a preset after a custom value clears the pencil", () => {
    const onChange = vi.fn();
    render(() => <Harness start={95_000} onChange={onChange} />);
    fireEvent.change(select(), { target: { value: "60000" } });
    expect(onChange).toHaveBeenCalledWith(60_000);
    expect(shown()).toBe("1 min");
    expect(labels()).toEqual(["Immediate", "30 s", "1 min", "2 min", "Custom…"]);
  });

  it("MX-39 choosing the custom time shown with a pencil changes nothing", () => {
    const onChange = vi.fn();
    render(() => <Harness start={95_000} onChange={onChange} />);
    fireEvent.change(select(), { target: { value: "current" } });
    expect(onChange).not.toHaveBeenCalled();
    expect(shown()).toBe("1:35 ✎");
  });

  it("MX-49 disables the select while it is told to", () => {
    render(() => <Harness start={0} onChange={vi.fn()} disabled />);
    expect(select().disabled).toBe(true);
  });
});
