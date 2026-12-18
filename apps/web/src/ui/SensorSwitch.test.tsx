import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { SensorSwitch } from "./SensorSwitch.js";
import STYLES from "./SensorSwitch.module.css?raw";

import type { SensorControlProps } from "./SensorSwitch.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

/** Props of a sensor switch that is off. */
function offProps(over: Partial<SensorControlProps> = {}): SensorControlProps {
  return { label: "ECG leads", checked: false, stateText: "off", onChange: vi.fn(), ...over };
}

describe("SensorSwitch", () => {
  it("MX-115 MX-03 is one switch across the card, named by the sensor label, with the state in aria-checked", () => {
    render(() => <SensorSwitch {...offProps({ checked: true, stateText: "on" })} />);
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    const control = screen.getByRole("switch", { name: "ECG leads" });
    expect(control.tagName).toBe("BUTTON");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(control.getAttribute("data-state")).toBe("on");
  });

  it("MX-115 puts the track above the label inside the one button, so a tap on either toggles it", () => {
    const { container } = render(() => <SensorSwitch {...offProps()} />);
    const control = screen.getByRole("switch");
    const [track, label] = Array.from(control.children);
    expect(track?.getAttribute("aria-hidden")).toBe("true");
    expect(label?.textContent).toBe("ECG leads");
    expect(container.querySelectorAll("button,input,a")).toHaveLength(1);
  });

  it("MX-115 MX-03 calls onChange with the opposite state on a click on the card, the track and the label", () => {
    const onChange = vi.fn();
    render(() => <SensorSwitch {...offProps({ onChange })} />);
    const control = screen.getByRole("switch");
    fireEvent.click(control);
    fireEvent.click(screen.getByText("ECG leads"));
    fireEvent.click(control.firstElementChild ?? control);
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenNthCalledWith(1, true);
  });

  it("MX-115 MX-03 describes the state as a word that is only for assistive technology and not part of the name (UI-32)", () => {
    const Harness: Component = () => {
      const [on, setOn] = createSignal(false);
      return (
        <SensorSwitch
          {...offProps({ onChange: setOn })}
          checked={on()}
          stateText={on() ? "on" : "off"}
        />
      );
    };
    render(() => <Harness />);
    const control = screen.getByRole("switch", { name: "ECG leads" });
    expect(control.getAttribute("aria-describedby")).not.toBeNull();
    expect(screen.getByRole("switch", { description: "off" })).toBe(control);
    fireEvent.click(control);
    expect(screen.getByRole("switch", { description: "on" })).toBe(control);
    const hint = document.getElementById(control.getAttribute("aria-describedby") ?? "");
    expect(hint?.parentElement).toBe(control.parentElement);
    expect(control.contains(hint)).toBe(false);
    expect(declarationsOf(STYLES, ".hint").get("clip-path")).toBe("inset(50%)");
  });

  it("MX-115 MX-03 shows the off state neutral and the disabled state muted, described by its reason and not operable", () => {
    const onChange = vi.fn();
    render(() => (
      <div>
        <SensorSwitch {...offProps({ label: "Off", onChange })} />
        <SensorSwitch
          {...offProps({ label: "Muted", disabled: true, stateText: "after connect", onChange })}
        />
      </div>
    ));
    expect(screen.getByRole("switch", { name: "Off" }).getAttribute("data-state")).toBe("off");
    const muted = screen.getByRole("switch", { name: "Muted", description: "after connect" });
    expect(muted.getAttribute("data-state")).toBe("disabled");
    expect(muted.hasAttribute("disabled")).toBe(true);
    fireEvent.click(muted);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("MX-115 MX-03 a pending switch is busy, not operable and wins over disabled and on", () => {
    const onChange = vi.fn();
    render(() => (
      <SensorSwitch
        {...offProps({
          checked: true,
          pending: true,
          disabled: true,
          stateText: "waiting",
          onChange,
        })}
      />
    ));
    const control = screen.getByRole("switch", { name: "ECG leads", description: "waiting" });
    expect(control.getAttribute("aria-busy")).toBe("true");
    expect(control.hasAttribute("disabled")).toBe(true);
    expect(control.getAttribute("data-state")).toBe("pending");
    fireEvent.click(control);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("MX-115 a switch that is not pending has no aria-busy", () => {
    render(() => <SensorSwitch {...offProps()} />);
    expect(screen.getByRole("switch").hasAttribute("aria-busy")).toBe(false);
  });

  it("MX-115 cuts a long label on one line with an ellipsis and keeps its full text as the accessible name", () => {
    const long = "Temperature probe on the left forearm";
    render(() => <SensorSwitch {...offProps({ label: long })} />);
    expect(screen.getByRole("switch", { name: long }).getAttribute("title")).toBe(long);
    const label = declarationsOf(STYLES, ".label");
    expect(label.get("text-overflow")).toBe("ellipsis");
    expect(label.get("white-space")).toBe("nowrap");
    expect(label.get("overflow")).toBe("hidden");
    expect(label.get("font-size")).toBe("0.6875rem");
    expect(label.get("font-weight")).toBe("700");
  });

  it("MX-115 is 56 px high and full width with a 10 px radius, a 4 px gap and 6 px 4 px of padding", () => {
    const card = declarationsOf(STYLES, ".card");
    expect(card.get("height")).toBe("var(--control-lg)");
    expect(card.get("width")).toBe("100%");
    expect(card.get("border-radius")).toBe("0.625rem");
    expect(card.get("gap")).toBe("var(--app-space-1)");
    expect(card.get("padding")).toBe("0.375rem var(--app-space-1)");
    expect(card.get("border")).toBe("var(--border-width) solid var(--color-hairline)");
  });

  it("MX-115 draws a 36 x 20 px track with a 16 px knob 2 px from its edge", () => {
    const track = declarationsOf(STYLES, ".track");
    expect(track.get("width")).toBe("2.25rem");
    expect(track.get("height")).toBe("1.25rem");
    const knob = declarationsOf(STYLES, ".knob");
    expect(knob.get("width")).toBe("1rem");
    expect(knob.get("height")).toBe("1rem");
    expect(knob.get("top")).toBe("0.125rem");
    expect(knob.get("left")).toBe("0.125rem");
    expect(declarationsOf(STYLES, '.card[aria-checked="true"] .knob').get("transform")).toBe(
      "translateX(1rem)",
    );
  });

  it("MX-115 draws the on card in the ok tint with an ok border, the off card neutral, and a 3 px focus ring and a hover tint around the whole card", () => {
    expect(declarationsOf(STYLES, '.card[data-state="on"]').get("background-color")).toBe(
      "var(--color-ok-tint)",
    );
    expect(declarationsOf(STYLES, '.card[data-state="on"]').get("border-color")).toBe(
      "var(--color-ok)",
    );
    expect(declarationsOf(STYLES, ".card").get("background-color")).toBe("var(--color-paper)");
    expect(declarationsOf(STYLES, '.card[data-state="disabled"]').get("background-color")).toBe(
      "var(--color-disabled-surface)",
    );
    expect(declarationsOf(STYLES, ".card:focus-visible").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
    expect(declarationsOf(STYLES, ".card:hover:not(:disabled)").get("background-color")).toBe(
      "var(--color-soft)",
    );
  });
});

describe("SensorSwitch placeholder", () => {
  it("MX-115 MX-116 is a dashed card of the size of the sensor card with the text and no control", () => {
    render(() => <SensorSwitch variant="placeholder" label="no sensor" />);
    expect(screen.getByText("no sensor")).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    const placeholder = declarationsOf(STYLES, ".placeholder");
    expect(placeholder.get("border")).toBe("var(--border-width) dashed var(--color-field-border)");
    expect(placeholder.get("height")).toBe("var(--control-lg)");
    expect(placeholder.get("width")).toBe("100%");
    expect(placeholder.get("border-radius")).toBe("0.625rem");
  });

  it("MX-115 is not focusable and cuts a long text", () => {
    render(() => <SensorSwitch variant="placeholder" label="no sensor of its own" />);
    const box = screen.getByText("no sensor of its own");
    expect(box.hasAttribute("tabindex")).toBe(false);
    const text = declarationsOf(STYLES, ".placeholder > span");
    expect(text.get("text-overflow")).toBe("ellipsis");
    expect(text.get("white-space")).toBe("nowrap");
    expect(text.get("overflow")).toBe("hidden");
    expect(box.tagName).toBe("SPAN");
    expect(box.parentElement?.className).toContain("placeholder");
  });
});
