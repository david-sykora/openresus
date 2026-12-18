import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { InfoTip, panelOffset, panelSide } from "./InfoTip.js";
import TIP from "./InfoTip.module.css?raw";

afterEach(() => {
  cleanup();
});

function mount(onSelect: () => void = () => undefined): void {
  render(() => (
    <div>
      <input aria-label="Other field" />
      <InfoTip
        label="What it means"
        text="First explanation."
        action={{ label: "More…", onSelect }}
      />
      <InfoTip label="What else" text="Second explanation." />
      <p data-testid="outside" />
    </div>
  ));
}

function button(name: string): HTMLElement {
  return screen.getByRole("button", { name });
}

describe("InfoTip", () => {
  it("PO-05 is a closed button with aria-expanded false, aria-controls and no panel", () => {
    mount();
    const tip = button("What it means");
    expect(tip.tagName).toBe("BUTTON");
    expect(tip.getAttribute("type")).toBe("button");
    expect(tip.getAttribute("aria-expanded")).toBe("false");
    expect(tip.getAttribute("aria-controls")).toBeTruthy();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("PO-05 opens a note panel on a click and points aria-controls at it", () => {
    mount();
    const tip = button("What it means");
    fireEvent.click(tip);
    const note = screen.getByRole("note");
    expect(note.textContent).toContain("First explanation.");
    expect(note.id).toBe(tip.getAttribute("aria-controls"));
    expect(tip.getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("PO-05 closes on a second tap and the focus stays on the button", () => {
    mount();
    const tip = button("What it means");
    tip.focus();
    fireEvent.click(tip);
    fireEvent.click(tip);
    expect(screen.queryByRole("note")).toBeNull();
    expect(tip.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(tip);
  });

  it("PO-05 closes with Escape and returns the focus to the button", () => {
    mount();
    const tip = button("What it means");
    fireEvent.click(tip);
    within(screen.getByRole("note")).getByRole("button", { name: "More…" }).focus();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("note")).toBeNull();
    expect(document.activeElement).toBe(tip);
  });

  it("PO-05 ignores the other keys while it is open", () => {
    mount();
    fireEvent.click(button("What it means"));
    fireEvent.keyDown(document.body, { key: "a" });
    expect(screen.getByRole("note")).toBeTruthy();
  });

  it("PO-05 closes on a click outside, and returns the focus only when the click took it nowhere", () => {
    mount();
    const tip = button("What it means");
    fireEvent.click(tip);
    fireEvent.click(screen.getByTestId("outside"));
    expect(screen.queryByRole("note")).toBeNull();
    expect(document.activeElement).toBe(tip);
    fireEvent.click(tip);
    const field = screen.getByLabelText("Other field");
    field.focus();
    fireEvent.click(field);
    expect(screen.queryByRole("note")).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  it("PO-05 stays open on a click inside the panel", () => {
    mount();
    fireEvent.click(button("What it means"));
    fireEvent.click(screen.getByText("First explanation."));
    expect(screen.getByRole("note")).toBeTruthy();
  });

  it("PO-05 keeps at most one tip open: opening another closes the first", () => {
    mount();
    fireEvent.click(button("What it means"));
    fireEvent.click(button("What else"));
    const notes = screen.getAllByRole("note");
    expect(notes).toHaveLength(1);
    expect(notes[0]?.textContent).toContain("Second explanation.");
    expect(button("What it means").getAttribute("aria-expanded")).toBe("false");
    expect(button("What else").getAttribute("aria-expanded")).toBe("true");
  });

  it("PO-05 opens nothing on hover or focus alone", () => {
    mount();
    const tip = button("What it means");
    fireEvent.pointerEnter(tip);
    fireEvent.mouseOver(tip);
    tip.focus();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("PO-05 closes the panel and puts the focus on the button before the link acts", () => {
    const seen: (Element | null)[] = [];
    const onSelect = vi.fn(() => {
      seen.push(document.activeElement);
    });
    mount(onSelect);
    const tip = button("What it means");
    fireEvent.click(tip);
    fireEvent.click(screen.getByRole("button", { name: "More…" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([tip]);
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("PO-05 has no link in a tip without an action", () => {
    mount();
    fireEvent.click(button("What else"));
    expect(within(screen.getByRole("note")).queryByRole("button")).toBeNull();
  });

  it("PO-05 gives its place back when it is removed while open", () => {
    const first = render(() => <InfoTip label="Gone" text="Gone." />);
    fireEvent.click(screen.getByRole("button", { name: "Gone" }));
    first.unmount();
    render(() => <InfoTip label="Next" text="Next." />);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getAllByRole("note")).toHaveLength(1);
  });
});

describe("InfoTip placement", () => {
  it("PO-05 does not move a panel that fits", () => {
    expect(panelOffset(100, 340, 1180)).toBe(0);
  });

  it("PO-05 moves a panel that runs over the right edge to the left, keeping 8 px", () => {
    expect(panelOffset(1000, 340, 1180)).toBe(-168);
    expect(panelOffset(832, 340, 1180)).toBe(0);
    expect(panelOffset(833, 340, 1180)).toBe(-1);
  });

  it("PO-05 moves a panel that would start left of the window to the right edge margin", () => {
    expect(panelOffset(2, 200, 1180)).toBe(6);
    expect(panelOffset(8, 200, 1180)).toBe(0);
  });

  it("PO-05 keeps a panel inside a window that is as narrow as a phone", () => {
    const offset = panelOffset(300, 342, 390);
    expect(offset).toBe(-260);
    expect(300 + offset).toBeGreaterThanOrEqual(8);
    expect(300 + offset + 342).toBeLessThanOrEqual(390 - 8);
  });
});

describe("InfoTip side", () => {
  it("PO-05 opens under the button while the panel fits below it", () => {
    expect(panelSide(100, 144, 120, 820)).toBe("below");
    expect(panelSide(100, 144, 668, 820)).toBe("below");
  });

  it("PO-05 opens over the button when the room below is too small and the room above is larger", () => {
    expect(panelSide(700, 744, 120, 820)).toBe("above");
    expect(panelSide(600, 644, 170, 820)).toBe("above");
  });

  it("PO-05 stays under the button when neither side has room and below has more", () => {
    expect(panelSide(100, 144, 900, 820)).toBe("below");
    expect(panelSide(200, 244, 900, 820)).toBe("below");
  });

  it("PO-05 marks the side on the panel; without layout it stays below", () => {
    mount();
    fireEvent.click(button("What it means"));
    expect(screen.getByRole("note").getAttribute("data-side")).toBe("below");
  });

  it("PO-05 draws the panel over the button for the side above", () => {
    expect(declarationsOf(TIP, '.panel[data-side="above"]').get("inset-block")).toBe("auto 100%");
  });
});

describe("InfoTip look", () => {
  it("has a 44 px target around a 28 px round button with an 18 px icon", () => {
    expect(declarationsOf(TIP, ".button").get("min-width")).toBe("var(--target-min)");
    expect(declarationsOf(TIP, ".button").get("min-height")).toBe("var(--target-min)");
    expect(declarationsOf(TIP, ".circle").get("width")).toBe("1.75rem");
    expect(declarationsOf(TIP, ".circle").get("height")).toBe("1.75rem");
    expect(declarationsOf(TIP, ".circle").get("border-radius")).toBe("var(--radius-pill)");
    expect(declarationsOf(TIP, ".icon").get("width")).toBe("1.125rem");
    expect(declarationsOf(TIP, ".button").get("color")).toBe("var(--color-muted)");
  });

  it("PO-05 draws the panel on the raised surface with the border colour, a 10 px radius, the shadow token and 340 px at most", () => {
    const panel = declarationsOf(TIP, ".panel");
    expect(panel.get("background-color")).toBe("var(--color-raised)");
    expect(panel.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(panel.get("border-radius")).toBe("0.625rem");
    expect(panel.get("box-shadow")).toBe("var(--shadow-card)");
    expect(panel.get("max-width")).toBe("min(21.25rem, calc(100vw - 1rem))");
    expect(panel.get("font-size")).toBe("var(--font-size-small)");
  });

  it("shows the focus ring in the focus colour", () => {
    expect(declarationsOf(TIP, ".button:focus-visible").get("outline")).toBe(
      "var(--focus-width) solid var(--color-focus)",
    );
  });
});
