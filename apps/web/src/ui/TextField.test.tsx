import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { TextField } from "./TextField.js";
import FIELD from "./TextField.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("TextField", () => {
  it("names the field by its label and reports every input", () => {
    const onInput = vi.fn();
    render(() => (
      <TextField id="code" label="Training code" value="AB" variant="mono" onInput={onInput} />
    ));
    const field = screen.getByLabelText("Training code");
    expect(field).toHaveProperty("value", "AB");
    fireEvent.input(field, { target: { value: "ABC" } });
    expect(onInput).toHaveBeenCalledWith("ABC");
  });

  it("AR-05 marks the input for a recording only when asked, for both variants of the box", () => {
    render(() => (
      <>
        <TextField id="a" label="Plain" value="" variant="text" onInput={vi.fn()} />
        <TextField id="b" label="Code" value="" variant="code" analyticsMask onInput={vi.fn()} />
        <TextField id="c" label="Find" value="" variant="search" analyticsMask onInput={vi.fn()} />
      </>
    ));
    expect(screen.getByLabelText("Plain").hasAttribute("data-analytics-mask")).toBe(false);
    expect(screen.getByLabelText("Code").hasAttribute("data-analytics-mask")).toBe(true);
    expect(screen.getByLabelText("Find").hasAttribute("data-analytics-mask")).toBe(true);
  });

  it("hides the label visually and keeps it as the name", () => {
    const { container } = render(() => (
      <TextField
        id="code"
        label="Training code"
        value=""
        variant="mono"
        labelHidden
        onInput={vi.fn()}
      />
    ));
    expect(container.querySelector("label")?.className).toContain("hiddenLabel");
    expect(screen.getByLabelText("Training code")).toBeTruthy();
  });

  it("submits on Enter only when a handler is given", () => {
    const onSubmit = vi.fn();
    render(() => (
      <TextField
        id="code"
        label="Training code"
        value=""
        variant="mono"
        onInput={vi.fn()}
        onSubmit={onSubmit}
      />
    ));
    const field = screen.getByLabelText("Training code");
    fireEvent.keyDown(field, { key: "a" });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    cleanup();
    render(() => (
      <TextField id="code" label="Training code" value="" variant="text" onInput={vi.fn()} />
    ));
    expect(fireEvent.keyDown(screen.getByLabelText("Training code"), { key: "Enter" })).toBe(true);
  });

  it("asks for capitals, turns autocomplete off and marks an invalid field", () => {
    render(() => (
      <TextField
        id="code"
        label="Training code"
        value=""
        variant="mono"
        capitals
        invalid
        describedBy="why"
        onInput={vi.fn()}
      />
    ));
    const field = screen.getByLabelText("Training code");
    expect(field.getAttribute("autocapitalize")).toBe("characters");
    expect(field.getAttribute("autocomplete")).toBe("off");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe("why");
  });

  it("has no autocapitalize request and is not invalid by default", () => {
    render(() => <TextField id="name" label="Name" value="" variant="text" onInput={vi.fn()} />);
    const field = screen.getByLabelText("Name");
    expect(field.hasAttribute("autocapitalize")).toBe(false);
    expect(field.getAttribute("aria-invalid")).toBe("false");
  });

  it("draws the plain field and the mono variant with 0.3 em letter spacing", () => {
    const control = declarationsOf(FIELD, ".control");
    expect(control.get("background-color")).toBe("var(--color-bg)");
    expect(control.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(control.get("border-radius")).toBe("var(--radius-sm)");
    expect(control.get("min-height")).toBe("var(--control-md)");
    const mono = declarationsOf(FIELD, ".mono");
    expect(mono.get("font-family")).toBe("var(--font-mono)");
    expect(mono.get("letter-spacing")).toBe("0.3em");
    expect(mono.get("min-height")).toBe("var(--control-lg)");
    expect(mono.get("font-weight")).toBe("700");
  });
});

describe("LK-03 code field", () => {
  it("LK-03 shows a visible label above the code field and names the field by it", () => {
    const { container } = render(() => (
      <TextField id="code" label="Training code" value="K7MX2Q" variant="code" onInput={vi.fn()} />
    ));
    const label = container.querySelector("label");
    expect(label?.className).toContain("codeLabel");
    expect(label?.className).not.toContain("hiddenLabel");
    expect(label?.nextElementSibling).toBe(screen.getByLabelText("Training code"));
    expect(screen.getByLabelText("Training code").className).toContain("code");
  });

  it("LK-03 can still hide the label of a code field and keeps it as the name", () => {
    const { container } = render(() => (
      <TextField
        id="code"
        label="Training code"
        value=""
        variant="code"
        labelHidden
        onInput={vi.fn()}
      />
    ));
    expect(container.querySelector("label")?.className).toContain("hiddenLabel");
    expect(screen.getByLabelText("Training code")).toBeTruthy();
  });

  it("LK-03 sets aria-invalid and links the error line with aria-describedby", () => {
    render(() => (
      <div>
        <TextField
          id="code"
          label="Training code"
          value="K7MX2Q"
          variant="code"
          invalid
          describedBy="code-error"
          onInput={vi.fn()}
        />
        <p id="code-error">{"No training has this code."}</p>
      </div>
    ));
    const field = screen.getByLabelText("Training code");
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe("code-error");
    expect(screen.getByRole("textbox", { description: "No training has this code." })).toBe(field);
  });

  it("LL-06 asks the keyboard of a code field for no autocorrection, a text layout and a go key; the other variants do not", () => {
    render(() => (
      <div>
        <TextField
          id="code"
          label="Training code"
          value=""
          variant="code"
          capitals
          onInput={vi.fn()}
        />
        <TextField id="plain" label="Name" value="" variant="text" onInput={vi.fn()} />
      </div>
    ));
    const code = screen.getByLabelText("Training code");
    expect(code.getAttribute("autocorrect")).toBe("off");
    expect(code.getAttribute("enterkeyhint")).toBe("go");
    expect(code.getAttribute("inputmode")).toBe("text");
    expect(code.getAttribute("autocapitalize")).toBe("characters");
    expect(code.getAttribute("autocomplete")).toBe("off");
    expect(code.getAttribute("spellcheck")).toBe("false");
    expect(code.hasAttribute("maxlength")).toBe(false);
    const plain = screen.getByLabelText("Name");
    expect(plain.hasAttribute("autocorrect")).toBe(false);
    expect(plain.hasAttribute("enterkeyhint")).toBe(false);
    expect(plain.hasAttribute("inputmode")).toBe(false);
  });

  it("LK-03 reports a valid code field as not invalid and keeps the typed case", () => {
    const onInput = vi.fn();
    render(() => (
      <TextField id="code" label="Training code" value="" variant="code" onInput={onInput} />
    ));
    const field = screen.getByLabelText("Training code");
    expect(field.getAttribute("aria-invalid")).toBe("false");
    fireEvent.input(field, { target: { value: "k7mx2q" } });
    expect(onInput).toHaveBeenCalledWith("k7mx2q");
  });

  it("LK-03 draws the code field 56 px high with a 2 px field border on the paper", () => {
    const code = declarationsOf(FIELD, ".code");
    expect(code.get("height")).toBe("var(--control-lg)");
    expect(code.get("border")).toBe("0.125rem solid var(--color-field-border)");
    expect(code.get("background-color")).toBe("var(--color-paper)");
    expect(code.get("border-radius")).toBe("var(--radius-sm)");
    expect(code.get("font-family")).toBe("var(--font-mono)");
    expect(code.get("font-size")).toBe("1.625rem");
    expect(code.get("font-weight")).toBe("600");
    expect(code.get("letter-spacing")).toBe("0.18em");
    expect(code.get("padding")).toBe("0 0.875rem");
    expect(code.has("text-transform")).toBe(false);
  });

  it("LK-03 widens the type and the spacing from --split", () => {
    const split = FIELD.slice(FIELD.indexOf("@media (--split)"));
    expect(split).toContain("font-size: 1.75rem");
    expect(split).toContain("letter-spacing: 0.2em");
    expect(split).toContain("padding: 0 1rem");
  });

  it("LK-03 thickens the invalid border to 3 px in the error colour and takes 1 px from the padding", () => {
    const invalid = declarationsOf(FIELD, '.code[aria-invalid="true"]');
    expect(invalid.get("border")).toBe("0.1875rem solid var(--color-error)");
    expect(invalid.get("padding")).toBe("0 0.8125rem");
  });

  it("LK-03 uses the ink ring on the code field and leaves the mono and text fields alone", () => {
    expect(declarationsOf(FIELD, ".code:focus-visible").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
    expect(declarationsOf(FIELD, ".mono").get("letter-spacing")).toBe("0.3em");
    expect(declarationsOf(FIELD, ".control:focus-visible").get("outline")).toBe(
      "var(--focus-width) solid var(--color-focus)",
    );
    expect(declarationsOf(FIELD, ".invalid").get("border-color")).toBe("var(--color-danger)");
  });
});

describe("SX-34 the search field", () => {
  it("SX-34 shows the label above a box with a magnifier and the placeholder, and reports the input", () => {
    const onInput = vi.fn();
    const { container } = render(() => (
      <TextField
        id="find"
        label="Search scenarios"
        variant="search"
        placeholder="Scenario name"
        value=""
        onInput={onInput}
      />
    ));
    const field = screen.getByRole("textbox", { name: "Search scenarios" });
    expect(field.getAttribute("placeholder")).toBe("Scenario name");
    expect(field.getAttribute("inputmode")).toBe("search");
    expect(field.getAttribute("enterkeyhint")).toBe("search");
    expect(container.querySelector("label")?.className).not.toContain("hiddenLabel");
    expect(field.parentElement?.querySelector("svg[data-icon='search']")).not.toBeNull();
    expect(field.parentElement?.className).toContain("searchBox");
    fireEvent.input(field, { target: { value: "als" } });
    expect(onInput).toHaveBeenCalledWith("als");
  });

  it("SX-34 draws the box with a 2 px field border on the paper, 52 px high (48 px from --split), and the ink ring while it has the focus", () => {
    const box = declarationsOf(FIELD, ".searchBox");
    expect(box.get("border")).toBe("0.125rem solid var(--color-field-border)");
    expect(box.get("background-color")).toBe("var(--color-paper)");
    expect(box.get("min-height")).toBe("3.25rem");
    expect(box.get("border-radius")).toBe("var(--radius-sm)");
    expect(declarationsOf(FIELD, ".searchBox:focus-within").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
    const split = FIELD.slice(FIELD.indexOf("@media (--split)"));
    expect(split).toContain("min-height: 3rem");
  });

  it("SX-34 leaves the other variants as a plain input without the box", () => {
    render(() => <TextField id="plain" label="Name" variant="text" value="" onInput={vi.fn()} />);
    const field = screen.getByRole("textbox", { name: "Name" });
    expect(field.parentElement?.className).not.toContain("searchBox");
    expect(field.getAttribute("inputmode")).toBeNull();
  });
});
