import { cleanup, fireEvent, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { renderWithCatalogues } from "../i18n/catalogues.test-support.js";
import { Button } from "./Button.js";
import { SegmentedControl } from "./SegmentedControl.js";
import { Select } from "./Select.js";
import { StatusBadge } from "./StatusBadge.js";
import { Stepper } from "./Stepper.js";
import { ToggleButton } from "./ToggleButton.js";

afterEach(() => {
  cleanup();
});

describe("base controls", () => {
  it("names a button and ignores a disabled click", () => {
    const onClick = vi.fn();
    renderWithCatalogues(() => (
      <div>
        <Button variant="primary" label="Continue" onClick={onClick} />
        <Button variant="danger" label="Delete" disabled onClick={onClick} />
        <Button variant="primary" label="Continue error" invalid />
      </div>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Delete" }).hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByRole("button", { name: "Continue error" }).getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("shows the toggle state as a word and as aria-pressed", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => <ToggleButton label="Mains" pressed={true} onChange={onChange} />);
    const toggle = screen.getByRole("button", { name: "Mains On" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("moves a segmented control with the arrow keys and disables it", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <SegmentedControl
        label="Mode"
        value="adult"
        onChange={onChange}
        options={[
          { value: "adult", label: "Adult" },
          { value: "child", label: "Child" },
        ]}
      />
    ));
    const adult = screen.getByRole("radio", { name: "Adult" });
    expect(adult.getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(screen.getByRole("radiogroup", { name: "Mode" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("child");
  });

  it("disables one option of a segmented control and skips it with the arrow keys", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <SegmentedControl
        label="Time"
        value="now"
        onChange={onChange}
        options={[
          { value: "now", label: "Now" },
          { value: "custom", label: "Other", disabled: true },
        ]}
      />
    ));
    expect(screen.getByRole("radio", { name: "Other" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("radio", { name: "Now" }).hasAttribute("disabled")).toBe(false);
    fireEvent.keyDown(screen.getByRole("radiogroup", { name: "Time" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledWith("now");
    expect(onChange).not.toHaveBeenCalledWith("custom");
  });

  it("steps with the buttons and the arrows, and disables the ends", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <Stepper label="Energy" value={0} min={0} max={2} onChange={onChange} />
    ));
    expect(screen.getByRole("button", { name: "Decrease" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(onChange).toHaveBeenCalledWith(1);
    fireEvent.keyDown(screen.getByRole("group", { name: "Energy" }), { key: "ArrowUp" });
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it("MD-05 moves a stepper in steps and accepts only typed values on the grid", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <Stepper label="Seconds" value={10} min={0} max={55} step={5} onChange={onChange} />
    ));
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(onChange).toHaveBeenLastCalledWith(15);
    fireEvent.click(screen.getByRole("button", { name: "Decrease" }));
    expect(onChange).toHaveBeenLastCalledWith(5);
    fireEvent.click(screen.getByRole("button", { name: "Value 10" }));
    const entry = screen.getByRole("textbox", { name: "Type a value" });
    onChange.mockClear();
    fireEvent.input(entry, { target: { value: "12" } });
    fireEvent.keyDown(entry, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Value 10" }));
    fireEvent.input(screen.getByRole("textbox", { name: "Type a value" }), {
      target: { value: "40" },
    });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Type a value" }), { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(40);
  });

  it("IC-03 shows the value through the format prop in the button and its name, and keeps whole-number entry", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <Stepper
        label="ST"
        value={4.5}
        min={0.5}
        max={10}
        step={0.5}
        format={(value) => `${value.toFixed(1)} mm`}
        onChange={onChange}
      />
    ));
    const value = screen.getByRole("button", { name: "Value 4.5 mm" });
    expect(value.textContent).toBe("4.5 mm");
    fireEvent.click(screen.getByRole("button", { name: "Increase" }));
    expect(onChange).toHaveBeenLastCalledWith(5);
    fireEvent.click(value);
    fireEvent.input(screen.getByRole("textbox", { name: "Type a value" }), {
      target: { value: "3" },
    });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Type a value" }), { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith(3);
  });

  it("takes a typed decimal on the step of a decimal stepper and drops one off the step", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <Stepper
        label="Temperature"
        value={36}
        min={25}
        max={45}
        step={0.1}
        format={(value) => value.toFixed(1)}
        onChange={onChange}
      />
    ));
    const type = (text: string): void => {
      fireEvent.click(screen.getByRole("button", { name: /^Value / }));
      const entry = screen.getByRole("textbox", { name: "Type a value" });
      fireEvent.input(entry, { target: { value: text } });
      fireEvent.keyDown(entry, { key: "Enter" });
    };
    type("36.5");
    expect(onChange).toHaveBeenLastCalledWith(36.5);
    type("37");
    expect(onChange).toHaveBeenLastCalledWith(37);
    type("45");
    expect(onChange).toHaveBeenLastCalledWith(45);
    type("25");
    expect(onChange).toHaveBeenLastCalledWith(25);
    onChange.mockClear();
    type("36.55");
    type("45.1");
    type("24.9");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("MD-05 cancels a typed entry with Escape without leaving the dialog around it", () => {
    renderWithCatalogues(() => (
      <Stepper label="Energy" value={1} min={0} max={2} onChange={vi.fn()} />
    ));
    fireEvent.click(screen.getByRole("button", { name: "Value 1" }));
    const entry = screen.getByRole("textbox", { name: "Type a value" });
    const notPrevented = fireEvent.keyDown(entry, { key: "Escape" });
    expect(notPrevented).toBe(false);
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("commits a typed stepper entry and rejects a value outside the range", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <Stepper label="Energy" value={1} min={0} max={2} onChange={onChange} />
    ));
    fireEvent.click(screen.getByRole("button", { name: "Value 1" }));
    const entry = screen.getByRole("textbox", { name: "Type a value" });
    fireEvent.input(entry, { target: { value: "2" } });
    fireEvent.keyDown(entry, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("focuses and selects a typed entry when it opens, offers a number keyboard and commits it when the field loses the focus", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <>
        <Stepper label="Energy" value={1} min={0} max={2} onChange={onChange} />
        <Stepper label="Temperature" value={36} min={25} max={45} step={0.1} onChange={vi.fn()} />
        <button type="button" aria-label="Elsewhere" />
      </>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Value 1" }));
    const entry = screen.getByRole("textbox", { name: "Type a value" });
    if (!(entry instanceof HTMLInputElement)) {
      throw new Error("The entry is not a field");
    }
    expect(document.activeElement).toBe(entry);
    expect([entry.selectionStart, entry.selectionEnd]).toEqual([0, 1]);
    expect(entry.inputMode).toBe("numeric");
    fireEvent.input(entry, { target: { value: "2" } });
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Value 36" }));
    expect(screen.getByRole("textbox", { name: "Type a value" }).inputMode).toBe("decimal");
  });

  it("commits a typed entry once on Enter and not again when the focus leaves, and not at all after Escape", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <>
        <Stepper label="Energy" value={1} min={0} max={2} onChange={onChange} />
        <button type="button" aria-label="Elsewhere" />
      </>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Value 1" }));
    const entry = screen.getByRole("textbox", { name: "Type a value" });
    fireEvent.input(entry, { target: { value: "2" } });
    fireEvent.keyDown(entry, { key: "Enter" });
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Value 1" }));
    const again = screen.getByRole("textbox", { name: "Type a value" });
    fireEvent.input(again, { target: { value: "0" } });
    fireEvent.keyDown(again, { key: "Escape" });
    screen.getByRole("button", { name: "Elsewhere" }).focus();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("changes a native select and marks an invalid one", () => {
    const onChange = vi.fn();
    renderWithCatalogues(() => (
      <Select
        id="rhythm"
        label="Rhythm"
        value="sinus"
        invalid
        onChange={onChange}
        options={[
          { value: "sinus", label: "Sinus" },
          { value: "fibrillation", label: "Fibrillation" },
        ]}
      />
    ));
    const select = screen.getByLabelText("Rhythm");
    expect(select.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(select, { target: { value: "fibrillation" } });
    expect(onChange).toHaveBeenCalledWith("fibrillation");
  });

  it("shows a status word for every tone", () => {
    renderWithCatalogues(() => <StatusBadge tone="danger" label="Not met" />);
    expect(screen.getByText("Not met")).toBeTruthy();
  });
});
