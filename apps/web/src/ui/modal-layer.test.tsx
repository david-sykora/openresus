import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dialog, Sheet } from "./Dialog.js";
import { closeOpenModals } from "./modal-stack.js";

import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Props of {@link Nested}. */
interface NestedProps {
  readonly keepSecond?: boolean;
}

/** A page with a header and a dock that go inert, and a sheet opened by a button (CR-05). */
const Page: Component = () => {
  const [open, setOpen] = createSignal(false);
  const close = (): void => {
    setOpen(false);
  };
  return (
    <div>
      <header data-modal-inert="">
        <button
          type="button"
          onClick={() => {
            setOpen(true);
          }}
        >
          {"Open"}
        </button>
        <button type="button">{"Header other"}</button>
      </header>
      <footer data-modal-inert="">
        <button type="button">{"Dock A"}</button>
        <button type="button">{"Dock B"}</button>
      </footer>
      <Sheet
        open={open()}
        onClose={close}
        title="Surface"
        titleId="surface-title"
        closeLabel="Close"
      >
        <button type="button">{"Inside"}</button>
      </Sheet>
    </div>
  );
};

function tab(shift = false): void {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab", shiftKey: shift });
}

function focused(): string {
  return document.activeElement?.textContent ?? "";
}

function openPage(): HTMLElement {
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  return screen.getByRole("dialog", { name: "Surface" });
}

describe("modal layer", () => {
  it("CR-05 puts the surface in a scrim layer that covers the whole window", () => {
    render(() => <Page />);
    const scrim = openPage().parentElement;
    expect(scrim?.className).toMatch(/layer/u);
    expect(scrim?.className).not.toMatch(/AboveBar/u);
    expect(scrim?.contains(screen.getByRole("button", { name: "Dock A" }))).toBe(false);
  });

  it("CR-05 makes the header and the dock inert only while the surface is open", () => {
    render(() => <Page />);
    const header = screen.getByRole("banner");
    const dock = screen.getByRole("contentinfo");
    expect(header.hasAttribute("inert")).toBe(false);
    openPage();
    expect(header.hasAttribute("inert")).toBe(true);
    expect(dock.hasAttribute("inert")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(header.hasAttribute("inert")).toBe(false);
    expect(dock.hasAttribute("inert")).toBe(false);
  });

  it("CR-05 opens without showModal, in the open state, with the dialog semantics", () => {
    const showModal = vi.fn();
    HTMLDialogElement.prototype.showModal = showModal;
    try {
      render(() => <Page />);
      const dialog = openPage();
      expect(showModal).not.toHaveBeenCalled();
      expect(dialog.hasAttribute("open")).toBe(true);
      expect(dialog.getAttribute("aria-modal")).toBe("true");
      expect(dialog.getAttribute("aria-labelledby")).toBe("surface-title");
    } finally {
      // jsdom has no showModal; remove the stand-in so no other test sees it.
      Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    }
  });

  it("CR-05 moves focus into the surface and gives it back to the opener on close", () => {
    render(() => <Page />);
    const opener = screen.getByRole("button", { name: "Open" });
    opener.focus();
    const dialog = openPage();
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(document.activeElement).toBe(opener);
  });

  it("CR-05 cycles Tab through the surface only", () => {
    render(() => <Page />);
    openPage();
    expect(focused()).toBe("×");
    const forward: string[] = [];
    for (let step = 0; step < 4; step += 1) {
      tab();
      forward.push(focused());
    }
    expect(forward).toEqual(["Inside", "×", "Inside", "×"]);
  });

  it("CR-05 cycles Shift+Tab backwards through the surface only", () => {
    render(() => <Page />);
    openPage();
    tab(true);
    expect(focused()).toBe("Inside");
    tab(true);
    expect(focused()).toBe("×");
  });

  it("CR-05 starts the cycle at the surface when focus is somewhere else", () => {
    render(() => <Page />);
    openPage();
    screen.getByRole("button", { name: "Header other" }).focus();
    tab();
    expect(focused()).toBe("×");
  });

  it("CR-05 leaves Escape to an inner control that handled it", () => {
    render(() => <Page />);
    openPage();
    const inside = screen.getByRole("button", { name: "Inside" });
    inside.addEventListener("keydown", (event) => {
      event.preventDefault();
    });
    fireEvent.keyDown(inside, { key: "Escape" });
    expect(screen.getByRole("dialog", { name: "Surface" })).toBeTruthy();
  });

  it("CR-05 closes with Escape", () => {
    render(() => <Page />);
    openPage();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("CR-05 closes a sheet and a dialog on a click outside, but not on a click inside", () => {
    const { unmount } = render(() => <Page />);
    const dialog = openPage();
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog", { name: "Surface" })).toBeTruthy();
    const scrim = dialog.parentElement;
    if (scrim !== null) {
      fireEvent.pointerDown(scrim);
      fireEvent.click(scrim);
    }
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
    render(() => <Nested />);
    const first = screen.getByRole("dialog", { name: "First" }).parentElement;
    if (first !== null) {
      fireEvent.pointerDown(first);
      fireEvent.click(first);
    }
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("CR-05 does not close when a drag that began inside ends on the scrim", () => {
    render(() => <Page />);
    const dialog = openPage();
    fireEvent.pointerDown(dialog);
    const scrim = dialog.parentElement;
    if (scrim !== null) {
      fireEvent.click(scrim);
    }
    expect(screen.getByRole("dialog", { name: "Surface" })).toBeTruthy();
  });
});

/** Two surfaces, the second opened from inside the first. */
const Nested: Component<NestedProps> = (props) => {
  const [first, setFirst] = createSignal(true);
  const [second, setSecond] = createSignal(false);
  return (
    <div>
      <div data-modal-inert="">
        <button type="button">{"Dock"}</button>
      </div>
      <Dialog
        open={first()}
        onClose={() => {
          setFirst(false);
        }}
        title="First"
        titleId="first-title"
        closeLabel="Close first"
      >
        <button
          type="button"
          onClick={() => {
            setSecond(true);
          }}
        >
          {"Open second"}
        </button>
      </Dialog>
      <Dialog
        open={second()}
        onClose={() => {
          if (props.keepSecond !== true) {
            setSecond(false);
          }
        }}
        title="Second"
        titleId="second-title"
        closeLabel="Close second"
      >
        <button type="button">{"Second inside"}</button>
      </Dialog>
    </div>
  );
};

describe("modal stack", () => {
  it("CR-05 makes the surface below the top one inert and cycles focus in the top one only", () => {
    render(() => <Nested />);
    fireEvent.click(screen.getByRole("button", { name: "Open second" }));
    const first = screen.getByRole("dialog", { name: "First" });
    expect(first.parentElement?.hasAttribute("inert")).toBe(true);
    expect(
      screen.getByRole("dialog", { name: "Second" }).parentElement?.hasAttribute("inert"),
    ).toBe(false);
    const visited: string[] = [];
    for (let step = 0; step < 3; step += 1) {
      tab();
      visited.push(focused());
    }
    expect(visited).toEqual(["Second inside", "×", "Second inside"]);
    fireEvent.click(screen.getByRole("button", { name: "Close second" }));
    expect(first.parentElement?.hasAttribute("inert")).toBe(false);
  });

  it("CR-05 closes only the top surface with Escape", () => {
    render(() => <Nested />);
    fireEvent.click(screen.getByRole("button", { name: "Open second" }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Second" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "First" })).toBeTruthy();
  });

  it("CR-05 closes every open surface, the top one first, and reports that none is left", () => {
    render(() => <Nested />);
    fireEvent.click(screen.getByRole("button", { name: "Open second" }));
    expect(closeOpenModals()).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("CR-05 reports a surface that keeps itself open", () => {
    render(() => <Nested keepSecond />);
    fireEvent.click(screen.getByRole("button", { name: "Open second" }));
    expect(closeOpenModals()).toBe(false);
    expect(screen.getByRole("dialog", { name: "Second" })).toBeTruthy();
  });

  it("CR-05 reports true when nothing is open", () => {
    expect(closeOpenModals()).toBe(true);
  });
});
