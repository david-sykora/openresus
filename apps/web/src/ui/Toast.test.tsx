import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { DEFAULT_TOAST_DURATION_MS, Toast, ToastHost } from "./Toast.js";
import STYLES from "./Toast.module.css?raw";

import type { ToastRequest } from "./Toast.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

describe("Toast", () => {
  it("MX-05 a neutral toast is a status with its text and a × button named by the closeLabel", () => {
    render(() => <Toast text="Saved" tone="neutral" closeLabel="Close" onClose={vi.fn()} />);
    const toast = screen.getByRole("status");
    expect(toast.textContent).toContain("Saved");
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(toast.querySelector("svg[data-icon='alert-circle']")).toBeNull();
  });

  it("MX-05 a danger toast is an alert with an alert symbol", () => {
    render(() => <Toast text="Refused" tone="danger" closeLabel="Close" onClose={vi.fn()} />);
    const toast = screen.getByRole("alert");
    expect(toast.textContent).toContain("Refused");
    expect(toast.querySelector("svg[data-icon='alert-circle']")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("MX-05 the × closes it", () => {
    const onClose = vi.fn();
    render(() => <Toast text="Saved" tone="neutral" closeLabel="Close" onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("MX-05 closes itself at 5000 ms on the injected clock and not at 4999 ms", () => {
    const clock = createFakeClock();
    const onClose = vi.fn();
    render(() => (
      <Toast text="Saved" tone="neutral" closeLabel="Close" clock={clock} onClose={onClose} />
    ));
    clock.advanceBy(4999);
    expect(onClose).not.toHaveBeenCalled();
    clock.advanceBy(1);
    expect(onClose).toHaveBeenCalledOnce();
    expect(DEFAULT_TOAST_DURATION_MS).toBe(5000);
  });

  it("MX-05 closes after its own duration", () => {
    const clock = createFakeClock();
    const onClose = vi.fn();
    render(() => (
      <Toast
        text="Saved"
        tone="neutral"
        closeLabel="Close"
        clock={clock}
        durationMs={1200}
        onClose={onClose}
      />
    ));
    clock.advanceBy(1199);
    expect(onClose).not.toHaveBeenCalled();
    clock.advanceBy(1);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("MX-05 stays until the × without a clock", () => {
    const onClose = vi.fn();
    render(() => <Toast text="Saved" tone="neutral" closeLabel="Close" onClose={onClose} />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("MX-05 clears its timer when it leaves, so a gone toast never calls onClose", () => {
    const clock = createFakeClock();
    const onClose = vi.fn();
    const view = render(() => (
      <Toast text="Saved" tone="neutral" closeLabel="Close" clock={clock} onClose={onClose} />
    ));
    view.unmount();
    clock.advanceBy(10_000);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("MX-05 draws the × as a 44 px target and the box at most 36 rem wide", () => {
    const close = declarationsOf(STYLES, ".close");
    expect(close.get("width")).toBe("var(--control-md)");
    expect(close.get("height")).toBe("var(--control-md)");
    const toast = declarationsOf(STYLES, ".toast");
    expect(toast.get("max-width")).toBe("36rem");
    expect(toast.get("background-color")).toBe("var(--color-ink)");
    expect(declarationsOf(STYLES, '.toast[data-tone="danger"]').get("border-color")).toBe(
      "var(--color-error)",
    );
  });
});

interface HarnessProps {
  readonly clock: ReturnType<typeof createFakeClock>;
  readonly onClose?: (id: number) => void;
}

/** A host and a button that sends the next request. */
const HostHarness: Component<HarnessProps> = (props) => {
  const [request, setRequest] = createSignal<ToastRequest | undefined>(undefined);
  let next = 1;
  const send = (text: string, tone: ToastRequest["tone"]): void => {
    setRequest({ id: next, text, tone });
    next += 1;
  };
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          send(`Message ${String(next)}`, "neutral");
        }}
      >
        {"Send"}
      </button>
      <button
        type="button"
        onClick={() => {
          send("Refused", "danger");
        }}
      >
        {"Refuse"}
      </button>
      <ToastHost
        toast={request()}
        clock={props.clock}
        closeLabel="Close"
        {...(props.onClose === undefined ? {} : { onClose: props.onClose })}
      />
    </div>
  );
};

describe("ToastHost", () => {
  it("MX-05 shows nothing without a request", () => {
    render(() => <HostHarness clock={createFakeClock()} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("MX-05 shows one toast and closes it at 5000 ms, not at 4999 ms, and tells the owner", () => {
    const clock = createFakeClock();
    const onClose = vi.fn();
    render(() => <HostHarness clock={clock} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.getByRole("status").textContent).toContain("Message 1");
    clock.advanceBy(4999);
    expect(screen.queryByRole("status")).not.toBeNull();
    clock.advanceBy(1);
    expect(screen.queryByRole("status")).toBeNull();
    expect(onClose).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("MX-05 the × closes the toast and it stays closed", () => {
    const clock = createFakeClock();
    render(() => <HostHarness clock={clock} />);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("status")).toBeNull();
    clock.advanceBy(10_000);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("MX-05 a newer toast replaces the shown one, in its tone, and has its own five seconds", () => {
    const clock = createFakeClock();
    const onClose = vi.fn();
    render(() => <HostHarness clock={clock} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    clock.advanceBy(3000);
    fireEvent.click(screen.getByRole("button", { name: "Refuse" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert").textContent).toContain("Refused");
    clock.advanceBy(4999);
    expect(screen.queryByRole("alert")).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    clock.advanceBy(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onClose).toHaveBeenCalledExactlyOnceWith(2);
  });

  it("MX-05 uses the duration the owner gives", () => {
    const clock = createFakeClock();
    render(() => (
      <ToastHost
        toast={{ id: 1, text: "Quick", tone: "neutral" }}
        clock={clock}
        closeLabel="Close"
        durationMs={800}
      />
    ));
    clock.advanceBy(799);
    expect(screen.queryByRole("status")).not.toBeNull();
    clock.advanceBy(1);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("MX-05 sits at the bottom above the inset of the screen and does not catch the pointer outside the box", () => {
    const host = declarationsOf(STYLES, ".host");
    expect(host.get("bottom")).toBe("calc(var(--toast-inset, 0rem) + var(--app-space-4))");
    expect(host.get("pointer-events")).toBe("none");
    expect(host.get("justify-content")).toBe("center");
    expect(declarationsOf(STYLES, ".host .toast").get("pointer-events")).toBe("auto");
  });
});
