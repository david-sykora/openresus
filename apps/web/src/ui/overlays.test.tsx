import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AboutDialog } from "./AboutDialog.js";
import { Button } from "./Button.js";
import { Dialog, Sheet } from "./Dialog.js";
import { MenuButton } from "./MenuButton.js";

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
      </Dialog>
    </div>
  );
};

describe("overlays", () => {
  it("closes a dialog with Escape and returns focus", () => {
    render(() => <DialogHarness />);
    const opener = screen.getByRole("button", { name: "Open dialog" });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Dialog" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("closes a sheet from its × close button", () => {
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

  it("opens a menu, moves with the arrows and returns focus on Escape", async () => {
    render(() => (
      <MenuButton
        label="More"
        menuId="more-menu"
        actions={[
          { id: "end", label: "End training", onSelect: (): void => undefined },
          { id: "rename", label: "Rename", onSelect: (): void => undefined },
        ]}
      />
    ));
    const more = screen.getByRole("button", { name: "More" });
    fireEvent.click(more);
    const end = screen.getByRole("menuitem", { name: "End training" });
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(end);
    });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it("MX-86 draws a separator above an action and the label of a danger action in the danger tone", () => {
    render(() => (
      <MenuButton
        label="More"
        menuId="more-menu"
        actions={[
          { id: "about", label: "About", onSelect: (): void => undefined },
          {
            id: "end",
            label: "End run",
            tone: "danger",
            separatorBefore: true,
            onSelect: (): void => undefined,
          },
        ]}
      />
    ));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const items = screen.getAllByRole("menuitem");
    expect(items).toHaveLength(2);
    expect(items[0]?.getAttribute("data-tone")).toBeNull();
    expect(items[1]?.getAttribute("data-tone")).toBe("danger");
    const separators = screen.getAllByRole("separator");
    expect(separators).toHaveLength(1);
    expect(separators[0]?.nextElementSibling).toBe(items[1]);
    expect(separators[0]?.previousElementSibling).toBe(items[0]);
  });

  it("MX-86 moves with the arrows over the actions and skips the separator", async () => {
    render(() => (
      <MenuButton
        label="More"
        menuId="more-menu"
        actions={[
          { id: "about", label: "About", onSelect: (): void => undefined },
          { id: "end", label: "End run", separatorBefore: true, onSelect: (): void => undefined },
        ]}
      />
    ));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "About" }));
    });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "End run" }));
  });

  it("shows the app name, version, licence and disclaimer", () => {
    render(() => <AboutDialog open={true} onClose={() => undefined} />);
    expect(screen.getByRole("dialog", { name: "About" }).textContent).toContain("OpenResus");
    expect(screen.getByText("Version 0.0.0")).toBeTruthy();
    expect(screen.getByText("OpenResus is open source under GPL-3.0-only.")).toBeTruthy();
    expect(
      screen.getByText(
        "OpenResus is a tool for training in acute care. It is not a medical device and must never be used for patient care.",
      ),
    ).toBeTruthy();
  });
});
