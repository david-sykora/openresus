import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { Button } from "./Button.js";
import BUTTON from "./Button.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("Button", () => {
  it("sets aria-pressed only for a toggling button", () => {
    render(() => (
      <div>
        <Button variant="secondary" label="Plain" />
        <Button variant="secondary" label="On" pressed={true} />
        <Button variant="secondary" label="Off" pressed={false} />
      </div>
    ));
    expect(screen.getByRole("button", { name: "Plain" }).hasAttribute("aria-pressed")).toBe(false);
    expect(screen.getByRole("button", { name: "On" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Off" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("gives the accent variant its class and the large size its class", () => {
    render(() => <Button variant="accent" large label="Start" />);
    const button = screen.getByRole("button", { name: "Start" });
    expect(button.className).toContain("accent");
    expect(button.className).toContain("large");
  });

  it("gives the compact size its class and keeps the button a button", () => {
    render(() => <Button variant="secondary" compact label="Hned" />);
    const button = screen.getByRole("button", { name: "Hned" });
    expect(button.className).toContain("compact");
  });

  it("disables a busy button and ignores its click", () => {
    const onClick = vi.fn();
    render(() => <Button variant="primary" busy label="Save" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Button look", () => {
  it("draws the base button with a hairline border, --radius-sm and --control-md height", () => {
    const base = declarationsOf(BUTTON, ".button");
    expect(base.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(base.get("border-radius")).toBe("var(--radius-sm)");
    expect(base.get("min-height")).toBe("var(--control-md)");
    expect(declarationsOf(BUTTON, ".large").get("min-height")).toBe("var(--control-lg)");
  });

  it("draws the compact button 36 px high with a 44 px target from its pseudo element", () => {
    expect(declarationsOf(BUTTON, ".compact").get("min-height")).toBe("var(--control-sm)");
    const hit = declarationsOf(BUTTON, ".compact::after");
    expect(hit.get("inset")).toBe("calc(-1 * var(--app-space-1)) 0");
    expect(hit.get("content")).toBe('""');
  });

  it("fills primary and accent with the accent colour, its text colour and the card shadow", () => {
    const fill = declarationsOf(BUTTON, ".primary, .accent");
    expect(fill.get("background-color")).toBe("var(--color-accent)");
    expect(fill.get("color")).toBe("var(--color-accent-text)");
    expect(fill.get("box-shadow")).toBe("var(--shadow-card)");
    expect(
      declarationsOf(BUTTON, ".primary:hover:enabled, .accent:hover:enabled").get("filter"),
    ).toBe("brightness(1.12)");
    const disabled = declarationsOf(BUTTON, ".primary:disabled, .accent:disabled");
    expect(disabled.get("background-color")).toBe("var(--color-raised)");
    expect(disabled.get("box-shadow")).toBe("none");
  });

  it("draws secondary on the surface, quiet in the accent colour and danger outlined", () => {
    expect(declarationsOf(BUTTON, ".secondary").get("background-color")).toBe(
      "var(--color-surface)",
    );
    expect(declarationsOf(BUTTON, ".quiet").get("color")).toBe("var(--color-accent)");
    expect(declarationsOf(BUTTON, ".quiet").get("background-color")).toBe("transparent");
    expect(declarationsOf(BUTTON, ".danger").get("color")).toBe("var(--color-danger)");
    expect(declarationsOf(BUTTON, ".danger").get("border-color")).toBe("var(--color-danger)");
    expect(declarationsOf(BUTTON, ".danger").get("background-color")).toBe("transparent");
  });

  it("shows a pressed button in the selection colours with an accent border", () => {
    const pressed = declarationsOf(
      BUTTON,
      '.button[aria-pressed="true"], .pressedSample, .secondary:active:enabled, .quiet:active:enabled',
    );
    expect(pressed.get("background-color")).toBe("var(--color-selected-bg)");
    expect(pressed.get("color")).toBe("var(--color-selected-text)");
    expect(pressed.get("border-color")).toBe("var(--color-accent)");
  });
});

describe("LK-02 ink button", () => {
  it("LK-02 gives the ink variant its class and keeps it a plain button", () => {
    render(() => <Button variant="ink" block label="Join" />);
    const button = screen.getByRole("button", { name: "Join" });
    expect(button.className).toContain("ink");
    expect(button.className).toContain("block");
    expect(button.getAttribute("type")).toBe("button");
    expect(button.querySelector("svg")).toBeNull();
  });

  it("LK-02 disables a busy ink button, marks it busy and puts a hidden spinner before the label", () => {
    const onClick = vi.fn();
    render(() => <Button variant="ink" busy label="Creating training" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Creating training" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    const spinner = button.querySelector("svg");
    expect(spinner?.getAttribute("aria-hidden")).toBe("true");
    expect(spinner?.getAttribute("data-icon")).toBe("spinner");
    expect(button.firstElementChild).toBe(spinner);
    expect(button.textContent).toBe("Creating training");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("LK-02 disables an ink button without a spinner and without aria-busy", () => {
    render(() => <Button variant="ink" disabled label="Join" />);
    const button = screen.getByRole("button", { name: "Join" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.hasAttribute("aria-busy")).toBe(false);
    expect(button.querySelector("svg")).toBeNull();
  });

  it("LL-07 keeps a busy ink button without a spinner when the page asks for none, still disabled and busy", () => {
    const onClick = vi.fn();
    render(() => <Button variant="ink" busy spinner={false} label="Join" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Join" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.querySelector("svg")).toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("LK-02 shows no spinner on a busy button of another variant", () => {
    render(() => <Button variant="primary" busy label="Save" />);
    expect(screen.getByRole("button", { name: "Save" }).querySelector("svg")).toBeNull();
  });

  it("LK-02 can still draw the focus ring by sample", () => {
    render(() => <Button variant="ink" sample="focus" label="Join" />);
    expect(screen.getByRole("button", { name: "Join" }).className).toContain("focusSample");
  });

  it("LK-02 draws the ink button on --color-ink, 56 px high, with 8 px corners and no border", () => {
    const ink = declarationsOf(BUTTON, ".ink");
    expect(ink.get("background-color")).toBe("var(--color-ink)");
    expect(ink.get("color")).toBe("var(--color-on-ink)");
    expect(ink.get("min-height")).toBe("var(--control-lg)");
    expect(ink.get("font-size")).toBe("1.0625rem");
    expect(ink.get("font-weight")).toBe("600");
    expect(ink.get("border")).toBe("0");
    expect(declarationsOf(BUTTON, ".button").get("border-radius")).toBe("var(--radius-sm)");
  });

  it("LK-02 draws the disabled and busy ink button on the disabled surface with a 2 px hairline", () => {
    const disabled = declarationsOf(BUTTON, ".ink:disabled");
    expect(disabled.get("background-color")).toBe("var(--color-disabled-surface)");
    expect(disabled.get("color")).toBe("var(--color-ink-muted)");
    expect(disabled.get("border")).toBe("0.125rem solid var(--color-hairline)");
  });

  it("LK-02 draws the focus ring of the ink button in the ink colour, 3 px wide and 2 px off", () => {
    const ring = declarationsOf(
      BUTTON,
      ".ink:focus-visible, .ink.focusSample, .outline:focus-visible, .outline.focusSample",
    );
    expect(ring.get("outline")).toBe("var(--focus-ring-width) solid var(--color-ink)");
    expect(ring.get("outline-offset")).toBe("var(--focus-ring-offset)");
  });

  it("LK-02 stops the spinner with prefers-reduced-motion", () => {
    expect(declarationsOf(BUTTON, ".spinner").get("animation")).toContain("infinite");
    const reduced = BUTTON.slice(BUTTON.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain("animation: none");
  });

  it("LK-02 leaves the existing variants unchanged", () => {
    expect(declarationsOf(BUTTON, ".button").get("background-color")).toBe("var(--color-raised)");
    expect(declarationsOf(BUTTON, ".button:focus-visible, .focusSample").get("outline")).toBe(
      "var(--focus-width) solid var(--color-focus)",
    );
  });
});

describe("SX-18 outline button", () => {
  it("SX-18 gives the outline variant its class and keeps it a plain button", () => {
    render(() => <Button variant="outline" label="Copy" />);
    const button = screen.getByRole("button", { name: "Copy" });
    expect(button.className).toContain("outline");
    expect(button.getAttribute("type")).toBe("button");
    expect(button.querySelector("svg")).toBeNull();
  });

  it("SX-18 disables an outline button without a spinner even when it is busy", () => {
    const onClick = vi.fn();
    render(() => <Button variant="outline" busy label="Copy" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Copy" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.querySelector("svg")).toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("SX-18 draws the outline button with a 2 px border in the text colour on the page, 44 px high", () => {
    const outline = declarationsOf(BUTTON, ".outline");
    expect(outline.get("color")).toBe("var(--color-ink)");
    expect(outline.get("background-color")).toBe("var(--color-paper)");
    expect(outline.get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(declarationsOf(BUTTON, ".button").get("min-height")).toBe("var(--control-md)");
  });

  it("SX-18 draws the disabled outline button on the disabled surface with a hairline border", () => {
    const disabled = declarationsOf(BUTTON, ".outline:disabled");
    expect(disabled.get("background-color")).toBe("var(--color-disabled-surface)");
    expect(disabled.get("border-color")).toBe("var(--color-hairline)");
  });

  it("SX-18 shows the ink focus ring on the outline button", () => {
    const ring = declarationsOf(
      BUTTON,
      ".ink:focus-visible, .ink.focusSample, .outline:focus-visible, .outline.focusSample",
    );
    expect(ring.get("outline")).toBe("var(--focus-ring-width) solid var(--color-ink)");
  });
});

describe("MX-04 chip button", () => {
  it("MX-04 is a plain button named by its label, with the chip class and no dot or chevron by default", () => {
    const { container } = render(() => <Button variant="chip" label="MonitorL15 · on" />);
    const button = screen.getByRole("button", { name: "MonitorL15 · on" });
    expect(button.className).toContain("chip");
    expect(button.querySelector(":scope > span:not([aria-hidden])")?.textContent).toBe(
      "MonitorL15 · on",
    );
    expect(container.querySelector("[aria-hidden='true']")).toBeNull();
    expect(container.querySelector("svg")).toBeNull();
    expect(button.hasAttribute("data-attention")).toBe(false);
    expect(button.hasAttribute("data-mono")).toBe(false);
  });

  it.each(["ok", "neutral", "danger"] as const)(
    "MX-04 the %s tone draws a decorative leading dot of that tone",
    (tone) => {
      render(() => <Button variant="chip" tone={tone} label="Monitor" />);
      const button = screen.getByRole("button", { name: "Monitor" });
      const dot = button.firstElementChild;
      expect(dot?.getAttribute("data-tone")).toBe(tone);
      expect(dot?.getAttribute("aria-hidden")).toBe("true");
      expect(button.lastElementChild?.textContent).toBe("Monitor");
    },
  );

  it("MX-04 draws a trailing chevron that is hidden from assistive technology and turned to the right", () => {
    render(() => <Button variant="chip" chevron label="Monitor" />);
    const button = screen.getByRole("button", { name: "Monitor" });
    const chevron = button.querySelector("svg[data-icon='chevron-down']");
    expect(chevron?.getAttribute("aria-hidden")).toBe("true");
    expect(button.lastElementChild).toBe(chevron);
    expect(declarationsOf(BUTTON, ".chip > svg").get("transform")).toBe("rotate(-90deg)");
  });

  it("MX-04 attention marks the button and draws a danger dot over the tone", () => {
    render(() => <Button variant="chip" attention tone="ok" label="Monitor lost" />);
    const button = screen.getByRole("button", { name: "Monitor lost" });
    expect(button.hasAttribute("data-attention")).toBe(true);
    expect(button.firstElementChild?.getAttribute("data-tone")).toBe("danger");
    const rule = declarationsOf(BUTTON, ".chip[data-attention]");
    expect(rule.get("border-width")).toBe("0.125rem");
    expect(rule.get("border-color")).toBe("var(--color-danger)");
    expect(declarationsOf(BUTTON, '.chip > span[data-tone="danger"]').get("background-color")).toBe(
      "var(--color-danger)",
    );
  });

  it("MX-04 attention without a tone still draws the danger dot", () => {
    render(() => <Button variant="chip" attention label="Lost" />);
    expect(
      screen.getByRole("button", { name: "Lost" }).firstElementChild?.getAttribute("data-tone"),
    ).toBe("danger");
  });

  it("MX-04 the mono option marks the button; the label then has the mono face and letter spacing (UI-33)", () => {
    render(() => <Button variant="chip" mono label="AAAAAA" />);
    expect(screen.getByRole("button", { name: "AAAAAA" }).hasAttribute("data-mono")).toBe(true);
    const rule = declarationsOf(BUTTON, ".chip[data-mono] > span:not([aria-hidden])");
    expect(rule.get("font-family")).toBe("var(--font-mono)");
    expect(rule.get("letter-spacing")).toBe("0.1em");
  });

  it("MX-04 draws the ok dot in the ok colour and the neutral dot muted", () => {
    expect(declarationsOf(BUTTON, '.chip > span[data-tone="ok"]').get("background-color")).toBe(
      "var(--color-ok)",
    );
    expect(declarationsOf(BUTTON, '.chip > span[aria-hidden="true"]').get("background-color")).toBe(
      "var(--color-muted)",
    );
  });

  it("MX-04 is at least 44 px high, a pill, and cuts a long label with an ellipsis", () => {
    expect(declarationsOf(BUTTON, ".button").get("min-height")).toBe("var(--control-md)");
    const chip = declarationsOf(BUTTON, ".chip");
    expect(chip.get("border-radius")).toBe("var(--radius-pill)");
    expect(chip.get("max-width")).toBe("100%");
    const label = declarationsOf(BUTTON, ".chip > span");
    expect(label.get("text-overflow")).toBe("ellipsis");
    expect(label.get("white-space")).toBe("nowrap");
    expect(label.get("overflow")).toBe("hidden");
  });

  it("MX-04 shows the ink focus ring and the disabled surface, and calls onClick", () => {
    const onClick = vi.fn();
    render(() => <Button variant="chip" label="Monitor" onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Monitor" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(declarationsOf(BUTTON, ".chip:focus-visible, .chip.focusSample").get("outline")).toBe(
      "var(--focus-ring-width) solid var(--color-ink)",
    );
    expect(declarationsOf(BUTTON, ".chip:disabled").get("background-color")).toBe(
      "var(--color-disabled-surface)",
    );
  });
});

describe("SX-58 SX-60 the outline button with icons", () => {
  it("SX-58 draws a leading icon before the label and keeps the label as the accessible name", () => {
    render(() => <Button variant="outline" label="Copy" leadingIcon={<svg data-icon="copy" />} />);
    const button = screen.getByRole("button", { name: "Copy" });
    const icon = button.querySelector("span[aria-hidden='true']");
    expect(icon?.querySelector("svg[data-icon='copy']")).not.toBeNull();
    expect(button.firstElementChild).toBe(icon);
  });

  it("SX-60 draws a trailing icon after the label and exposes aria-expanded and aria-controls", () => {
    render(() => (
      <Button
        variant="outline"
        tall
        expanded={false}
        controls="region"
        label="QR and link"
        trailingIcon={<svg data-icon="chevron" />}
      />
    ));
    const button = screen.getByRole("button", { name: "QR and link" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe("region");
    expect(button.lastElementChild?.getAttribute("aria-hidden")).toBe("true");
    expect(button.className).toContain("tall");
  });

  it("SX-60 sets neither aria-expanded nor an icon for a plain button, and draws the tall one 48 px high", () => {
    render(() => <Button variant="outline" label="Plain" />);
    const button = screen.getByRole("button", { name: "Plain" });
    expect(button.hasAttribute("aria-expanded")).toBe(false);
    expect(button.querySelector("[aria-hidden]")).toBeNull();
    expect(declarationsOf(BUTTON, ".outline.tall").get("min-height")).toBe("3rem");
  });
});
