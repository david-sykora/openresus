import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { Button } from "./Button.js";
import { Dialog, Sheet } from "./Dialog.js";
import OVERLAY from "./overlay.module.css?raw";

import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

const DialogHarness: Component = () => {
  const [open, setOpen] = createSignal(false);
  return (
    <div>
      <Button
        variant="secondary"
        label="Open dialog"
        onClick={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        onClose={() => {
          setOpen(false);
        }}
        title="Dialog"
        titleId="dialog-title"
        closeLabel="Close"
      >
        <p>{"The dialog is open."}</p>
        <button type="button">{"Inside"}</button>
      </Dialog>
    </div>
  );
};

describe("Dialog", () => {
  it("closes with the × button and returns focus", () => {
    render(() => <DialogHarness />);
    const opener = screen.getByRole("button", { name: "Open dialog" });
    opener.focus();
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("closes on a click on the scrim and returns focus", () => {
    render(() => <DialogHarness />);
    const opener = screen.getByRole("button", { name: "Open dialog" });
    opener.focus();
    fireEvent.click(opener);
    const scrim = screen.getByRole("dialog", { name: "Dialog" }).parentElement;
    expect(scrim).not.toBeNull();
    if (scrim === null) {
      return;
    }
    fireEvent.pointerDown(scrim);
    fireEvent.click(scrim);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("keeps the dialog open when the pointer starts inside", () => {
    render(() => <DialogHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Inside" }));
    fireEvent.click(screen.getByRole("button", { name: "Inside" }));
    expect(screen.getByRole("dialog", { name: "Dialog" })).toBeTruthy();
  });

  it("keeps the dialog open when the pointer hits the dialog surface itself", () => {
    render(() => <DialogHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = screen.getByRole("dialog", { name: "Dialog" });
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    expect(screen.getByRole("dialog", { name: "Dialog" })).toBeTruthy();
  });

  it("keeps the dialog open when a drag from the surface ends on the scrim", () => {
    render(() => <DialogHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = screen.getByRole("dialog", { name: "Dialog" });
    fireEvent.pointerDown(dialog);
    const scrim = dialog.parentElement;
    if (scrim !== null) {
      fireEvent.click(scrim);
    }
    expect(screen.getByRole("dialog", { name: "Dialog" })).toBeTruthy();
  });

  it("gives a sheet only the × close control", () => {
    const SheetHarness: Component = () => {
      const [open, setOpen] = createSignal(true);
      return (
        <Sheet
          open={open()}
          onClose={() => {
            setOpen(false);
          }}
          title="Sheet"
          titleId="sheet-title"
          closeLabel="Close"
        >
          <p>{"The sheet is open."}</p>
        </Sheet>
      );
    };
    render(() => <SheetHarness />);
    expect(screen.getByRole("button", { name: "Close" }).textContent).toBe("×");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Sheet" })).toBeNull();
  });

  /** A sheet opened by a button, with a way to close it from the page and a control outside it. */
  const SheetOpenerHarness: Component = () => {
    const [open, setOpen] = createSignal(false);
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setOpen(true);
          }}
        >
          {"Open sheet"}
        </button>
        <button type="button">{"Outside"}</button>
        <Sheet
          open={open()}
          onClose={() => {
            setOpen(false);
          }}
          title="Sheet"
          titleId="sheet-title"
          closeLabel="Close"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
            }}
          >
            {"Close from inside"}
          </button>
        </Sheet>
      </div>
    );
  };

  it("moves focus into a sheet when it opens and back to the opener on Escape", () => {
    render(() => <SheetOpenerHarness />);
    const opener = screen.getByRole("button", { name: "Open sheet" });
    opener.focus();
    fireEvent.click(opener);
    const sheet = screen.getByRole("dialog", { name: "Sheet" });
    expect(sheet.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(sheet, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Sheet" })).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("gives focus back to the opener when the page closes a sheet from inside", () => {
    render(() => <SheetOpenerHarness />);
    const opener = screen.getByRole("button", { name: "Open sheet" });
    opener.focus();
    fireEvent.click(opener);
    const inside = screen.getByRole("button", { name: "Close from inside" });
    inside.focus();
    fireEvent.click(inside);
    expect(screen.queryByRole("dialog", { name: "Sheet" })).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("leaves focus where the user moved it when the page closes a sheet", () => {
    render(() => <SheetOpenerHarness />);
    const opener = screen.getByRole("button", { name: "Open sheet" });
    opener.focus();
    fireEvent.click(opener);
    const outside = screen.getByRole("button", { name: "Outside" });
    outside.focus();
    fireEvent.click(screen.getByRole("button", { name: "Close from inside" }));
    expect(document.activeElement).toBe(outside);
  });
});

/** An adaptive dialog with an opener, like the About dialog of the landing page. */
interface AdaptiveHarnessProps {
  readonly onClose?: () => void;
}

const AdaptiveHarness: Component<AdaptiveHarnessProps> = (props) => {
  const [open, setOpen] = createSignal(false);
  return (
    <div>
      <Button
        variant="secondary"
        label="Open adaptive"
        onClick={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        presentation="adaptive"
        onClose={() => {
          props.onClose?.();
          setOpen(false);
        }}
        title="About the app"
        titleId="adaptive-title"
        closeLabel="Close"
      >
        <p>{"OpenResus"}</p>
      </Dialog>
    </div>
  );
};

function openAdaptive(): HTMLElement {
  render(() => <AdaptiveHarness />);
  const opener = screen.getByRole("button", { name: "Open adaptive" });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

describe("LK-09 adaptive Dialog", () => {
  it("LK-09 gives the adaptive surface and layer their classes and keeps the standard ones off", () => {
    openAdaptive();
    const dialog = screen.getByRole("dialog", { name: "About the app" });
    expect(dialog.className).toContain("adaptive");
    expect(dialog.className).not.toContain("dialog");
    expect(dialog.parentElement?.className).toContain("layerAdaptive");
    expect(dialog.parentElement?.className).not.toContain("layerSheet");
  });

  it("LK-09 keeps the standard dialog as it is without a presentation", () => {
    render(() => <DialogHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    const dialog = screen.getByRole("dialog", { name: "Dialog" });
    expect(dialog.className).toContain("dialog");
    expect(dialog.className).not.toContain("adaptive");
    expect(dialog.parentElement?.className).not.toContain("layerAdaptive");
    expect(screen.getByRole("button", { name: "Close" }).className).toContain("closeIcon");
  });

  it("LK-09 ignores the presentation on a sheet", () => {
    render(() => (
      <Sheet open onClose={() => undefined} title="Sheet" titleId="s" closeLabel="Close">
        <p>{"Body"}</p>
      </Sheet>
    ));
    expect(screen.getByRole("dialog", { name: "Sheet" }).className).toContain("sheet");
    expect(screen.getByRole("dialog", { name: "Sheet" }).className).not.toContain("adaptive");
  });

  it("LK-09 closes with a text action that has an × icon and the close label, and returns focus", () => {
    const opener = openAdaptive();
    const close = screen.getByRole("button", { name: "Close" });
    expect(close.textContent).toBe("Close");
    expect(close.querySelector("svg[data-icon='close']")?.getAttribute("aria-hidden")).toBe("true");
    expect(close.className).toContain("compact");
    expect(close.className).not.toContain("closeIcon");
    fireEvent.click(close);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("LK-09 moves the focus to the close action when it opens", () => {
    openAdaptive();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Close" }));
  });

  it("LK-09 closes with Escape and returns focus", () => {
    const opener = openAdaptive();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("LK-09 closes on a click outside and keeps the dialog for a click inside", () => {
    const onClose = vi.fn();
    render(() => <AdaptiveHarness onClose={onClose} />);
    const opener = screen.getByRole("button", { name: "Open adaptive" });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "About the app" });
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    const scrim = dialog.parentElement;
    if (scrim === null) {
      throw new Error("the dialog has no scrim layer");
    }
    fireEvent.pointerDown(scrim);
    fireEvent.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("LK-09 makes the page under the scrim inert while it is open", () => {
    render(() => (
      <div>
        <header data-modal-inert="">{"Page"}</header>
        <AdaptiveHarness />
      </div>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Open adaptive" }));
    expect(document.querySelector("header")?.hasAttribute("inert")).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.querySelector("header")?.hasAttribute("inert")).toBe(false);
  });

  it("LK-09 comes up from the bottom edge below 700 px with rounded top corners", () => {
    const adaptive = declarationsOf(OVERLAY, ".adaptive");
    expect(adaptive.get("inset")).toBe("auto 0 0");
    expect(adaptive.get("width")).toBe("100%");
    expect(adaptive.get("border-radius")).toBe("var(--radius-card) var(--radius-card) 0 0");
    expect(adaptive.get("background-color")).toBe("var(--color-paper)");
    expect(adaptive.get("color")).toBe("var(--color-ink)");
  });

  it("LK-09 is a centred dialog of at most 30 rem from 700 px of the overlay, by a container query", () => {
    const query = OVERLAY.slice(OVERLAY.lastIndexOf("@container (min-width: 700px)"));
    expect(query).toContain("width: min(30rem, calc(100% - 2 * var(--app-space-5)))");
    expect(query).toContain("margin: auto");
    expect(query).toContain("border-radius: var(--radius-card);");
    expect(OVERLAY).toContain("container-type: inline-size");
  });

  it("LK-09 never turns into the right-side sheet from --split", () => {
    const adaptiveRules = OVERLAY.slice(OVERLAY.indexOf("/* The adaptive dialog (LK-09)"));
    expect(adaptiveRules).not.toContain("@media (--split)");
    expect(adaptiveRules).not.toContain("inset: 0 0 0 auto");
  });
});

/** A panel with an opener and a button outside, like the panel "Tasks" of the run screen. */
const PanelHarness: Component = () => {
  const [open, setOpen] = createSignal(false);
  return (
    <div>
      <Button
        variant="secondary"
        label="Open panel"
        onClick={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        presentation="panel"
        onClose={() => {
          setOpen(false);
        }}
        title="Tasks"
        titleId="panel-title"
        closeLabel="Close panel"
      >
        <p>{"The tasks of the scenario."}</p>
        <button type="button">{"Inside"}</button>
      </Dialog>
    </div>
  );
};

/** Opens the panel from its opener and returns the opener. */
function openPanel(): HTMLElement {
  render(() => <PanelHarness />);
  const opener = screen.getByRole("button", { name: "Open panel" });
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

describe("MX-06 panel Dialog", () => {
  it("MX-06 marks the layer of the panel with its presentation and keeps the other classes off", () => {
    openPanel();
    const panel = screen.getByRole("dialog", { name: "Tasks" });
    expect(panel.parentElement?.getAttribute("data-presentation")).toBe("panel");
    expect(panel.className).toBe("");
    expect(panel.parentElement?.className).not.toContain("layerAdaptive");
    expect(panel.parentElement?.className).not.toContain("layerSheet");
  });

  it("MX-06 marks no other presentation and no sheet", () => {
    render(() => <DialogHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));
    expect(
      screen
        .getByRole("dialog", { name: "Dialog" })
        .parentElement?.hasAttribute("data-presentation"),
    ).toBe(false);
    cleanup();
    openAdaptive();
    expect(
      screen
        .getByRole("dialog", { name: "About the app" })
        .parentElement?.hasAttribute("data-presentation"),
    ).toBe(false);
    cleanup();
    render(() => (
      <Sheet open onClose={() => undefined} title="Sheet" titleId="s" closeLabel="Close">
        <p>{"Body"}</p>
      </Sheet>
    ));
    expect(
      screen
        .getByRole("dialog", { name: "Sheet" })
        .parentElement?.hasAttribute("data-presentation"),
    ).toBe(false);
  });

  it("MX-06 has a title row with the h2 and the square × button, not the text close action", () => {
    openPanel();
    const panel = screen.getByRole("dialog", { name: "Tasks" });
    expect(panel.querySelector("h2")?.textContent).toBe("Tasks");
    const close = screen.getByRole("button", { name: "Close panel" });
    expect(close.textContent).toBe("×");
    expect(close.className).toContain("closeIcon");
  });

  it("MX-06 closes with ×, with Escape and with a click outside, and returns focus to the opener (CR-05)", () => {
    const opener = openPanel();
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);

    fireEvent.click(opener);
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Tasks" }), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);

    fireEvent.click(opener);
    const scrim = screen.getByRole("dialog", { name: "Tasks" }).parentElement;
    if (scrim === null) {
      throw new Error("The panel has no scrim");
    }
    fireEvent.pointerDown(scrim);
    fireEvent.click(scrim);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("MX-06 keeps the page under it inert while it is open (CR-05)", () => {
    render(() => (
      <div>
        <div data-modal-inert="">
          <button type="button">{"Page"}</button>
        </div>
        <PanelHarness />
      </div>
    ));
    const page = screen.getByRole("button", { name: "Page" }).parentElement;
    fireEvent.click(screen.getByRole("button", { name: "Open panel" }));
    expect(page?.hasAttribute("inert")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(page?.hasAttribute("inert")).toBe(false);
  });

  it("MX-06 covers the window below 700 px of the overlay and opens from the right, 38.75 rem wide and at most the window, from 700 px", () => {
    const base = declarationsOf(OVERLAY, '.layer:where([data-presentation="panel"]) > dialog');
    expect(base.get("inset")).toBe("0");
    expect(base.get("width")).toBe("100%");
    expect(base.get("height")).toBe("100%");
    expect(base.get("border-radius")).toBe("0");
    expect(
      declarationsOf(OVERLAY, '.layer:where([data-presentation="panel"])').get("padding"),
    ).toBe("0");
    const from = OVERLAY.slice(
      OVERLAY.indexOf(
        '@container (min-width: 700px) {\n  .layer:where([data-presentation="panel"])',
      ),
    );
    const rule = from.slice(0, from.indexOf("}\n}") + 3);
    expect(rule).toContain("inset: 0 0 0 auto");
    expect(rule).toContain("width: min(38.75rem, 100%)");
    expect(OVERLAY).toContain("container-type: inline-size");
  });

  it("MX-06 is full height with a body that scrolls under the title row", () => {
    const surface = declarationsOf(OVERLAY, '.layer:where([data-presentation="panel"]) > dialog');
    expect(surface.get("overflow")).toBe("hidden");
    const body = declarationsOf(OVERLAY, '.layer:where([data-presentation="panel"]) .body');
    expect(body.get("overflow")).toBe("auto");
    expect(body.get("min-height")).toBe("0");
    expect(
      declarationsOf(OVERLAY, '.layer:where([data-presentation="panel"]) .titleRow').get(
        "flex-shrink",
      ),
    ).toBe("0");
  });

  it("MX-06 is not the right-side sheet of 36 rem and not a new modal mechanism", () => {
    openPanel();
    expect(screen.getByRole("dialog", { name: "Tasks" }).getAttribute("aria-modal")).toBe("true");
    expect(
      declarationsOf(OVERLAY, '.layer:where([data-presentation="panel"]) > dialog').get("width"),
    ).not.toBe("36rem");
  });
});
