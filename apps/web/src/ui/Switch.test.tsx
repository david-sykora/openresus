import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { Switch } from "./Switch.js";
import SWITCH from "./Switch.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("Switch", () => {
  it("is a switch named by its label with the state in aria-checked", () => {
    render(() => <Switch label="Mains" checked={true} onChange={vi.fn()} />);
    const toggle = screen.getByRole("switch", { name: "Mains" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("reports the opposite state on a click and on the label", () => {
    const onChange = vi.fn();
    render(() => <Switch label="Mains" checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch", { name: "Mains" }));
    fireEvent.click(screen.getByText("Mains"));
    expect(onChange).toHaveBeenNthCalledWith(1, true);
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("describes the switch with its hint", () => {
    render(() => (
      <Switch label="Mains" hint="Runs from the mains." checked={false} onChange={vi.fn()} />
    ));
    const toggle = screen.getByRole("switch", { name: "Mains" });
    const hintId = toggle.getAttribute("aria-describedby");
    expect(hintId).not.toBeNull();
    expect(document.getElementById(hintId ?? "")?.textContent).toBe("Runs from the mains.");
  });

  it("has no description without a hint", () => {
    render(() => <Switch label="Mains" checked={false} onChange={vi.fn()} />);
    expect(screen.getByRole("switch").hasAttribute("aria-describedby")).toBe(false);
  });

  it("does not react when disabled", () => {
    const onChange = vi.fn();
    render(() => <Switch label="Mains" checked={false} onChange={onChange} disabled />);
    const toggle = screen.getByRole("switch");
    expect(toggle.hasAttribute("disabled")).toBe(true);
    fireEvent.click(toggle);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("CR-20 Switch icon and coloured hint", () => {
  it("CR-20 draws a decorative icon before the label and keeps the switch named by its label", () => {
    const { container } = render(() => (
      <Switch
        label="SpO2 probe"
        icon={<svg data-testid="icon" />}
        checked={false}
        onChange={vi.fn()}
      />
    ));
    expect(container.querySelector("[aria-hidden='true'] [data-testid='icon']")).not.toBeNull();
    expect(screen.getByRole("switch", { name: "SpO2 probe" })).toBeTruthy();
  });

  it("CR-20 colours the hint ok or warn", () => {
    render(() => (
      <Switch label="Mains" hint="connected" hintTone="ok" checked={true} onChange={vi.fn()} />
    ));
    expect(screen.getByText("connected").getAttribute("data-tone")).toBe("ok");
    expect(declarationsOf(SWITCH, '.hint[data-tone="ok"]').get("color")).toBe("var(--color-ok)");
    expect(declarationsOf(SWITCH, '.hint[data-tone="warn"]').get("color")).toBe(
      "var(--color-warn)",
    );
  });
});

describe("Switch look", () => {
  it("measures the track 52 x 30 px", () => {
    const track = declarationsOf(SWITCH, ".track");
    expect(track.get("width")).toBe("52px");
    expect(track.get("height")).toBe("30px");
  });

  it("sets the state colour of the on border and knob (ok or warn) and the off track to --color-raised", () => {
    expect(declarationsOf(SWITCH, ".track").get("--switch-on")).toBe("var(--color-ok)");
    expect(declarationsOf(SWITCH, ".warn").get("--switch-on")).toBe("var(--color-warn)");
    expect(declarationsOf(SWITCH, ".track").get("background-color")).toBe("var(--color-raised)");
    expect(declarationsOf(SWITCH, '.track[aria-checked="true"]').get("border-color")).toBe(
      "var(--switch-on)",
    );
    expect(
      declarationsOf(SWITCH, '.track[aria-checked="true"] .knob').get("background-color"),
    ).toBe("var(--switch-on)");
  });

  it("dims a disabled switch to 50 % and draws the focus ring", () => {
    expect(declarationsOf(SWITCH, ".track:disabled").get("opacity")).toBe("0.5");
    expect(declarationsOf(SWITCH, ".track:focus-visible").get("outline")).toBe(
      "var(--focus-width) solid var(--color-focus)",
    );
  });
});

describe("MX-03 Switch under the knob", () => {
  it("MX-03 keeps the side layout without the stacked prop", () => {
    const { container } = render(() => <Switch label="Mains" checked={false} onChange={vi.fn()} />);
    expect(container.querySelector("[class*='stacked']")).toBeNull();
    expect(screen.getByText("Mains").getAttribute("title")).toBeNull();
  });

  it("MX-03 stacks the label under the knob, gives it its text as a title and hides the hint visually", () => {
    const { container } = render(() => (
      <Switch stacked hintHidden label="ECG leads" hint="on" checked={true} onChange={vi.fn()} />
    ));
    expect(container.querySelector("[class*='stacked']")).not.toBeNull();
    expect(screen.getByText("ECG leads").getAttribute("title")).toBe("ECG leads");
    expect(screen.getByText("on").className).toContain("hintHidden");
    expect(declarationsOf(SWITCH, ".stacked").get("flex-direction")).toBe("column-reverse");
    expect(declarationsOf(SWITCH, ".stacked .label").get("text-overflow")).toBe("ellipsis");
    expect(declarationsOf(SWITCH, ".stacked .track::after").get("inset")).toBe("-0.5rem 0");
  });

  it("MX-03 a busy switch exposes aria-busy and cannot be activated", () => {
    const onChange = vi.fn();
    render(() => <Switch busy label="Mains" checked={false} onChange={onChange} />);
    const toggle = screen.getByRole("switch");
    expect(toggle.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(toggle);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("MX-03 has no aria-busy when it is not busy", () => {
    render(() => <Switch label="Mains" checked={false} onChange={vi.fn()} />);
    expect(screen.getByRole("switch").hasAttribute("aria-busy")).toBe(false);
  });
});
