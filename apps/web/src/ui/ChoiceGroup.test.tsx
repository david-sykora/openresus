import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf, parseRules } from "../styles/css-rules.test-support.js";
import { ChoiceGroup } from "./ChoiceGroup.js";
import STYLES from "./ChoiceGroup.module.css?raw";

import type { ChoiceColumns, ChoiceOption } from "./ChoiceGroup.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

const OPTIONS: readonly ChoiceOption[] = [
  { value: "a", label: "Model A" },
  { value: "b", label: "Model B", disabled: true, describedBy: "why-b" },
  { value: "c", label: "Model C" },
  { value: "d", label: "Model D" },
];

/** Props of the harness that owns the chosen value like a page does. */
interface HarnessProps {
  readonly initial: string;
  readonly options?: readonly ChoiceOption[];
  readonly onChange?: (value: string) => void;
  readonly onIntent?: (value: string) => void;
  readonly columns?: ChoiceColumns;
  readonly columnsSplit?: ChoiceColumns;
  readonly columnsWide?: ChoiceColumns;
  readonly compact?: boolean;
  readonly dense?: boolean;
  readonly labelHidden?: boolean;
}

const Harness: Component<HarnessProps> = (props) => {
  const [value, setValue] = createSignal(props.initial);
  return (
    <ChoiceGroup
      label="Monitor model"
      labelHidden={props.labelHidden}
      options={props.options ?? OPTIONS}
      value={value()}
      columns={props.columns ?? 2}
      columnsSplit={props.columnsSplit ?? 4}
      columnsWide={props.columnsWide}
      compact={props.compact}
      dense={props.dense}
      onIntent={props.onIntent}
      onChange={(next) => {
        setValue(next);
        props.onChange?.(next);
      }}
    />
  );
};

function radio(name: string): HTMLElement {
  return screen.getByRole("radio", { name });
}

describe("LK-04 ChoiceGroup roles", () => {
  it("LK-04 is a radiogroup named by its label with one radio per option", () => {
    render(() => <Harness initial="a" />);
    expect(screen.getByRole("radiogroup", { name: "Monitor model" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(radio("Model A").tagName).toBe("BUTTON");
    expect(radio("Model A").getAttribute("type")).toBe("button");
  });

  it("LK-04 marks exactly the chosen option with aria-checked and a hidden check icon", () => {
    render(() => <Harness initial="c" />);
    const checked = screen
      .getAllByRole("radio")
      .map((option) => option.getAttribute("aria-checked"));
    expect(checked).toEqual(["false", "false", "true", "false"]);
    const icons = document.querySelectorAll("svg[data-icon='check']");
    expect(icons).toHaveLength(1);
    expect(icons[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(radio("Model C").contains(icons[0] ?? null)).toBe(true);
    expect(radio("Model C").textContent).toBe("Model C");
  });

  it("LK-04 shows the label visibly, or hides it and keeps it as the name", () => {
    const { container } = render(() => <Harness initial="a" />);
    expect(container.querySelector("span")?.className).toContain("label");
    expect(container.querySelector("span")?.className).not.toContain("hiddenLabel");
    cleanup();
    const hidden = render(() => <Harness initial="a" labelHidden />);
    expect(hidden.container.querySelector("span")?.className).toContain("hiddenLabel");
    expect(screen.getByRole("radiogroup", { name: "Monitor model" })).toBeTruthy();
  });

  it("LK-04 passes the description of an option and disables the disabled one", () => {
    render(() => <Harness initial="a" />);
    expect(radio("Model B").getAttribute("aria-describedby")).toBe("why-b");
    expect(radio("Model B").hasAttribute("disabled")).toBe(true);
    expect(radio("Model A").hasAttribute("aria-describedby")).toBe(false);
  });

  it("LK-04 sets the grid classes for the two column counts", () => {
    render(() => <Harness initial="a" columns={3} columnsSplit={1} />);
    const group = screen.getByRole("radiogroup");
    expect(group.className).toContain("columns3");
    expect(group.className).toContain("split1");
    cleanup();
    render(() => <Harness initial="a" columns={1} columnsSplit={2} />);
    expect(screen.getByRole("radiogroup").className).toContain("columns1");
    expect(screen.getByRole("radiogroup").className).toContain("split2");
    cleanup();
    render(() => <Harness initial="a" columns={4} columnsSplit={3} />);
    expect(screen.getByRole("radiogroup").className).toContain("columns4");
    expect(screen.getByRole("radiogroup").className).toContain("split3");
    cleanup();
    render(() => <Harness initial="a" columns={2} columnsSplit={4} />);
    expect(screen.getByRole("radiogroup").className).toContain("columns2");
    expect(screen.getByRole("radiogroup").className).toContain("split4");
  });
});

describe("LK-04 ChoiceGroup compact and wide grids", () => {
  it("LK-04 has no wide grid class and no compact class unless asked for", () => {
    render(() => <Harness initial="a" />);
    const group = screen.getByRole("radiogroup");
    expect(group.className).not.toMatch(/wide\d/u);
    expect(group.className).not.toContain("compact");
  });

  it("LK-04 sets the grid class of --wide for each column count and the compact class", () => {
    for (const [count, name] of [
      [1, "wide1"],
      [2, "wide2"],
      [3, "wide3"],
      [4, "wide4"],
      [5, "wide5"],
    ] as const) {
      render(() => <Harness initial="a" columnsSplit={2} columnsWide={count} compact />);
      const group = screen.getByRole("radiogroup");
      expect(group.className).toContain("split2");
      expect(group.className).toContain(name);
      expect(group.className).toContain("compact");
      cleanup();
    }
  });

  it("LK-04 changes the columns again only from --wide, in its own media block after the one of --split", () => {
    const wide = STYLES.slice(STYLES.indexOf("@media (--wide)"));
    expect(STYLES.indexOf("@media (--wide)")).toBeGreaterThan(STYLES.indexOf("@media (--split)"));
    expect(wide).toContain(".wide4");
    expect(wide).toContain("repeat(4, minmax(0, 1fr))");
    expect(wide).toContain(".wide5");
    expect(wide).toContain("repeat(5, minmax(0, 1fr))");
    expect(wide).not.toContain("min-height");
  });

  it("LK-04 draws a compact option with 6 px of side padding and a 4 px gap, and keeps the border and the font", () => {
    const compact = declarationsOf(STYLES, ".compact .option");
    expect(compact.get("padding-inline")).toBe("0.375rem");
    expect(compact.get("gap")).toBe("var(--app-space-1)");
    expect(compact.has("border")).toBe(false);
    expect(compact.has("font-size")).toBe(false);
  });
});

describe("LK-04 ChoiceGroup five columns and dense labels", () => {
  it("LK-04 sets the five-column classes below --split, from --split and from --wide", () => {
    render(() => <Harness initial="a" columns={5} columnsSplit={5} columnsWide={5} />);
    const group = screen.getByRole("radiogroup");
    expect(group.className).toContain("columns5");
    expect(group.className).toContain("split5");
    expect(group.className).toContain("wide5");
    expect(STYLES).toContain(".columns5");
    expect(STYLES).toContain(".split5");
    expect(declarationsOf(STYLES, ".columns5").get("grid-template-columns")).toBe(
      "repeat(5, minmax(0, 1fr))",
    );
  });

  it("LK-04 has no dense class unless asked for and then sets it", () => {
    render(() => <Harness initial="a" />);
    expect(screen.getByRole("radiogroup").className).not.toContain("dense");
    cleanup();
    render(() => <Harness initial="a" compact dense />);
    expect(screen.getByRole("radiogroup").className).toContain("dense");
  });

  it("LK-04 draws a dense label in the caption size token, no literal size", () => {
    const dense = declarationsOf(STYLES, ".dense .option");
    expect(dense.get("font-size")).toBe("var(--font-size-caption)");
    expect([...dense.keys()]).toEqual(["font-size"]);
  });
});

describe("LK-04 ChoiceGroup keyboard", () => {
  it("LK-04 puts only the chosen option in the tab order", () => {
    render(() => <Harness initial="c" />);
    const stops = screen.getAllByRole("radio").map((option) => option.getAttribute("tabindex"));
    expect(stops).toEqual(["-1", "-1", "0", "-1"]);
  });

  it("LK-04 gives the tab stop to the first usable option when the chosen one is unknown or disabled", () => {
    render(() => <Harness initial="none" />);
    expect(radio("Model A").getAttribute("tabindex")).toBe("0");
    cleanup();
    render(() => <Harness initial="b" />);
    expect(radio("Model A").getAttribute("tabindex")).toBe("0");
    expect(radio("Model B").getAttribute("tabindex")).toBe("-1");
  });

  it("LK-04 moves the choice and the focus with ArrowRight and ArrowDown, skipping disabled options", () => {
    const onChange = vi.fn();
    render(() => <Harness initial="a" onChange={onChange} />);
    radio("Model A").focus();
    fireEvent.keyDown(radio("Model A"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    expect(document.activeElement).toBe(radio("Model C"));
    expect(radio("Model C").getAttribute("aria-checked")).toBe("true");
    expect(radio("Model C").getAttribute("tabindex")).toBe("0");
    fireEvent.keyDown(radio("Model C"), { key: "ArrowDown" });
    expect(onChange).toHaveBeenLastCalledWith("d");
    expect(document.activeElement).toBe(radio("Model D"));
  });

  it("LK-04 wraps from the last option to the first and from the first to the last", () => {
    const onChange = vi.fn();
    render(() => <Harness initial="d" onChange={onChange} />);
    radio("Model D").focus();
    fireEvent.keyDown(radio("Model D"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("a");
    expect(document.activeElement).toBe(radio("Model A"));
    fireEvent.keyDown(radio("Model A"), { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("d");
    expect(document.activeElement).toBe(radio("Model D"));
    fireEvent.keyDown(radio("Model D"), { key: "ArrowUp" });
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("LK-04 goes to the first and the last usable option with Home and End", () => {
    const onChange = vi.fn();
    const options: readonly ChoiceOption[] = [
      { value: "a", label: "Model A", disabled: true },
      { value: "b", label: "Model B" },
      { value: "c", label: "Model C" },
      { value: "d", label: "Model D", disabled: true },
    ];
    render(() => <Harness initial="b" options={options} onChange={onChange} />);
    radio("Model B").focus();
    fireEvent.keyDown(radio("Model B"), { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    expect(document.activeElement).toBe(radio("Model C"));
    fireEvent.keyDown(radio("Model C"), { key: "Home" });
    expect(onChange).toHaveBeenLastCalledWith("b");
    expect(document.activeElement).toBe(radio("Model B"));
  });

  it("LK-04 starts from the chosen option when the focus is not on an option", () => {
    const onChange = vi.fn();
    render(() => <Harness initial="c" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("d");
  });

  it("LK-04 ignores other keys and an empty list of usable options", () => {
    const onChange = vi.fn();
    render(() => <Harness initial="a" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "Enter" });
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "x" });
    expect(onChange).not.toHaveBeenCalled();
    cleanup();
    const none: readonly ChoiceOption[] = [{ value: "a", label: "Model A", disabled: true }];
    render(() => <Harness initial="a" options={none} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "ArrowRight" });
    fireEvent.keyDown(screen.getByRole("radiogroup"), { key: "Home" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("LK-04 chooses an option on click and never a disabled one", () => {
    const onChange = vi.fn();
    render(() => <Harness initial="a" onChange={onChange} />);
    fireEvent.click(radio("Model B"));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(radio("Model D"));
    expect(onChange).toHaveBeenCalledWith("d");
    expect(radio("Model D").getAttribute("aria-checked")).toBe("true");
  });
});

describe("LK-04 ChoiceGroup intent", () => {
  it("LK-04 reports the intent of an option once, for the pointer and the focus", () => {
    const onIntent = vi.fn();
    render(() => <Harness initial="a" onIntent={onIntent} />);
    fireEvent.pointerEnter(radio("Model C"));
    fireEvent.pointerEnter(radio("Model C"));
    radio("Model C").focus();
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith("c");
    radio("Model D").focus();
    fireEvent.pointerEnter(radio("Model D"));
    expect(onIntent).toHaveBeenCalledTimes(2);
    expect(onIntent).toHaveBeenLastCalledWith("d");
  });

  it("LK-04 works without an intent callback", () => {
    render(() => <Harness initial="a" />);
    fireEvent.pointerEnter(radio("Model C"));
    expect(radio("Model C")).toBeTruthy();
  });
});

describe("LK-04 ChoiceGroup look", () => {
  it("LK-04 draws an option 48 px high below --split with a 2 px ink border and 8 px corners", () => {
    const option = declarationsOf(STYLES, ".option");
    expect(option.get("min-height")).toBe("3rem");
    expect(option.get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(option.get("border-radius")).toBe("var(--radius-sm)");
    expect(option.get("background-color")).toBe("var(--color-paper)");
    expect(option.get("font-weight")).toBe("500");
    expect(option.get("font-size")).toBe("0.9375rem");
  });

  it("LK-04 makes an option 44 px high from --split", () => {
    const split = STYLES.slice(STYLES.indexOf("@media (--split)"));
    expect(split).toContain("min-height: 2.75rem");
  });

  it("LK-04 fills the chosen option with ink, on-ink text and bold weight", () => {
    const chosen = declarationsOf(STYLES, '.option[aria-checked="true"]');
    expect(chosen.get("background-color")).toBe("var(--color-ink)");
    expect(chosen.get("color")).toBe("var(--color-on-ink)");
    expect(chosen.get("font-weight")).toBe("700");
  });

  it("LK-04 draws a disabled option with a hairline, muted text and no fill", () => {
    const disabled = declarationsOf(STYLES, ".option:disabled");
    expect(disabled.get("border-color")).toBe("var(--color-hairline)");
    expect(disabled.get("color")).toBe("var(--color-ink-muted)");
    expect(disabled.get("background-color")).toBe("var(--color-paper)");
  });

  it("LK-04 shows the 3 px ink ring on keyboard focus", () => {
    const ring = declarationsOf(STYLES, ".option:focus-visible");
    expect(ring.get("outline")).toBe("var(--focus-ring-width) solid var(--color-ink)");
    expect(ring.get("outline-offset")).toBe("var(--focus-ring-offset)");
  });
});

describe("SX-34 ChoiceGroup rows", () => {
  const ROW: readonly ChoiceOption[] = [
    { value: "manual", label: "Manual mode", description: "No scenario, no tasks" },
  ];

  it("SX-34 draws an option with a description as a row: the label and the muted line, the check icon while chosen, and the word for assistive technology", () => {
    const { container } = render(() => (
      <ChoiceGroup
        label="Mode"
        labelHidden
        options={ROW}
        value="manual"
        columns={1}
        columnsSplit={1}
        rows
        selectedText="Chosen"
        onChange={vi.fn()}
      />
    ));
    const option = screen.getByRole("radio", { name: /Manual mode/u });
    expect(option.getAttribute("aria-checked")).toBe("true");
    expect(option.textContent).toBe("Manual modeNo scenario, no tasksChosen");
    expect(option.querySelector("svg[data-icon='check']")).not.toBeNull();
    expect(option.querySelector("[class*='hiddenLabel']")?.textContent).toBe("Chosen");
    expect(container.querySelector("[role='radiogroup']")?.className).toContain("rows");
  });

  it("SX-34 leaves out the word and the icon while the option is not chosen", () => {
    render(() => (
      <ChoiceGroup
        label="Mode"
        options={ROW}
        value=""
        columns={1}
        columnsSplit={1}
        rows
        selectedText="Chosen"
        onChange={vi.fn()}
      />
    ));
    const option = screen.getByRole("radio", { name: /Manual mode/u });
    expect(option.getAttribute("aria-checked")).toBe("false");
    expect(option.textContent).toBe("Manual modeNo scenario, no tasks");
    expect(option.querySelector("svg")).toBeNull();
  });

  it("SX-34 draws a row at least 68 px high, left aligned, with the line muted (white on the chosen row)", () => {
    expect(declarationsOf(STYLES, ".rows .option").get("min-height")).toBe("4.25rem");
    expect(declarationsOf(STYLES, ".rows .option").get("text-align")).toBe("start");
    expect(declarationsOf(STYLES, ".rowDescription").get("color")).toBe("var(--color-ink-muted)");
    expect(
      declarationsOf(STYLES, '.option[aria-checked="true"] .rowDescription').get("color"),
    ).toBe("var(--color-on-ink)");
  });

  it("SX-34 keeps the same button, and so its focus, when the page builds new option objects", () => {
    const [disabled, setDisabled] = createSignal(false);
    render(() => (
      <ChoiceGroup
        label="Mode"
        options={[{ value: "a", label: "A", disabled: disabled() }]}
        value="a"
        columns={1}
        columnsSplit={1}
        onChange={vi.fn()}
      />
    ));
    const button = screen.getByRole("radio", { name: "A" });
    button.focus();
    setDisabled(true);
    expect(screen.getByRole("radio", { name: "A" })).toBe(button);
    setDisabled(false);
    expect(document.activeElement).toBe(button);
  });
});

describe("a group with one option", () => {
  it("does nothing for an arrow key, Home or End, because there is nowhere to move", () => {
    const onChange = vi.fn();
    render(() => (
      <ChoiceGroup
        label="Mode"
        options={[{ value: "manual", label: "Manual mode", description: "No scenario" }]}
        value="manual"
        columns={1}
        columnsSplit={1}
        rows
        onChange={onChange}
      />
    ));
    const only = screen.getByRole("radio", { name: /Manual mode/u });
    for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "Home", "End"]) {
      fireEvent.keyDown(only, { key });
    }
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(only);
    expect(onChange).toHaveBeenCalledWith("manual");
  });
});

describe("SX-61 SX-65 the fixed option heights", () => {
  it("SX-61 gives a tall group 52 px and a comfortable group 48 px at every width, and a regular group neither class", () => {
    const heights = [
      ["tall", "tall"],
      ["comfortable", "comfortable"],
      ["regular", undefined],
    ] as const;
    for (const [height, expected] of heights) {
      const { unmount } = render(() => (
        <ChoiceGroup
          label="Mode"
          options={[
            { value: "a", label: "A" },
            { value: "b", label: "B" },
          ]}
          value="a"
          columns={2}
          columnsSplit={2}
          height={height}
          onChange={vi.fn()}
        />
      ));
      const group = screen.getByRole("radiogroup", { name: "Mode" });
      expect(group.className.includes("tall")).toBe(expected === "tall");
      expect(group.className.includes("comfortable")).toBe(expected === "comfortable");
      unmount();
    }
    expect(declarationsOf(STYLES, ".tall .option").get("min-height")).toBe("3.25rem");
    expect(declarationsOf(STYLES, ".comfortable .option").get("min-height")).toBe("3rem");
  });
});

describe("SX-78 the inline ChoiceGroup", () => {
  const UNITS: readonly ChoiceOption[] = [
    { value: "mmHg", label: "mmHg" },
    { value: "kPa", label: "kPa" },
  ];

  it("SX-78 names the group by its label and the muted note together, and draws the note in its own element", () => {
    render(() => (
      <ChoiceGroup
        label="EtCO2"
        labelNote="(capnometry)"
        options={UNITS}
        value="mmHg"
        columns={2}
        columnsSplit={2}
        inline
        onChange={vi.fn()}
      />
    ));
    const group = screen.getByRole("radiogroup", { name: "EtCO2 (capnometry)" });
    const label = document.getElementById(group.getAttribute("aria-labelledby") ?? "");
    expect(label?.textContent).toBe("EtCO2 (capnometry)");
    expect(label?.querySelector("span")?.textContent).toBe("(capnometry)");
  });

  it("SX-78 leaves the note out without one, and the label is the whole name", () => {
    render(() => (
      <ChoiceGroup
        label="Temperature"
        options={UNITS}
        value="mmHg"
        columns={2}
        columnsSplit={2}
        inline
        onChange={vi.fn()}
      />
    ));
    const label = document.getElementById(
      screen.getByRole("radiogroup", { name: "Temperature" }).getAttribute("aria-labelledby") ?? "",
    );
    expect(label?.querySelector("span")).toBeNull();
  });

  it("SX-78 draws the chosen option without the check icon, so a short unit fits a 77 px option, and still marks it checked", () => {
    render(() => (
      <ChoiceGroup
        label="Units"
        options={UNITS}
        value="kPa"
        columns={2}
        columnsSplit={2}
        inline
        onChange={vi.fn()}
      />
    ));
    expect(radio("kPa").querySelector("svg")).toBeNull();
    expect(radio("kPa").getAttribute("aria-checked")).toBe("true");
    expect(radio("mmHg").getAttribute("aria-checked")).toBe("false");
  });

  it("SX-78 keeps the check icon in a group that is not inline", () => {
    render(() => (
      <ChoiceGroup
        label="Units"
        options={UNITS}
        value="kPa"
        columns={2}
        columnsSplit={2}
        onChange={vi.fn()}
      />
    ));
    expect(radio("kPa").querySelector("svg")).not.toBeNull();
  });

  it("SX-78 puts the label and the options in one row, the options 160 px wide (200 px from --split) with a 6 px gap, 44 px high, never wrapping", () => {
    expect(declarationsOf(STYLES, ".inline").get("flex-direction")).toBe("row");
    expect(declarationsOf(STYLES, ".inline").get("justify-content")).toBe("space-between");
    expect(declarationsOf(STYLES, ".inline .label").get("flex")).toBe("1");
    expect(declarationsOf(STYLES, ".inline .label").get("min-width")).toBe("0");
    expect(declarationsOf(STYLES, ".inline .label").get("overflow-wrap")).toBe("break-word");
    const options = parseRules(STYLES).filter((rule) => rule.selector === ".inline .options");
    expect(options[0]?.declarations.get("width")).toBe("10rem");
    expect(options[0]?.declarations.get("flex")).toBe("none");
    expect(options[0]?.declarations.get("gap")).toBe("0.375rem");
    expect(options[1]?.declarations.get("width")).toBe("12.5rem");
    expect(declarationsOf(STYLES, ".inline .option").get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(STYLES, ".inline .option").get("white-space")).toBe("nowrap");
    expect(declarationsOf(STYLES, ".labelNote").get("color")).toBe("var(--color-ink-muted)");
  });

  it("SX-78 puts the inline class on the group's row and not on a plain group", () => {
    const { container } = render(() => (
      <>
        <ChoiceGroup
          label="Inline"
          options={UNITS}
          value="kPa"
          columns={2}
          columnsSplit={2}
          inline
          onChange={vi.fn()}
        />
        <ChoiceGroup
          label="Plain"
          options={UNITS}
          value="kPa"
          columns={2}
          columnsSplit={2}
          onChange={vi.fn()}
        />
      </>
    ));
    const groups = container.querySelectorAll("[role='radiogroup']");
    expect(groups[0]?.parentElement?.className).toContain("inline");
    expect(groups[1]?.parentElement?.className).not.toContain("inline");
  });
});
