import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { NO_TOASTS, ToastsContext, createToasts, useToasts } from "./toast-store.js";

import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

describe("toasts of the run screen (MX-60)", () => {
  it("MX-60 start with none and show every call as a new request", () => {
    const toasts = createToasts();
    expect(toasts.current()).toBeUndefined();
    toasts.show("a", "neutral");
    const first = toasts.current();
    expect(first).toEqual({ id: 1, text: "a", tone: "neutral" });
    toasts.show("a", "neutral");
    expect(toasts.current()).toEqual({ id: 2, text: "a", tone: "neutral" });
    toasts.show("b", "danger");
    expect(toasts.current()).toEqual({ id: 3, text: "b", tone: "danger" });
  });

  it("MX-60 outside a run screen nothing is shown and nothing fails", () => {
    NO_TOASTS.show("x", "danger");
    expect(NO_TOASTS.current()).toBeUndefined();
  });

  it("MX-60 a part of the screen reaches the toasts of its run screen through the context", () => {
    const toasts = createToasts();
    const Part: Component = () => {
      useToasts().show("hello", "neutral");
      return <p data-testid="part" />;
    };
    render(() => (
      <ToastsContext.Provider value={toasts}>
        <Part />
      </ToastsContext.Provider>
    ));
    expect(screen.getByTestId("part")).toBeTruthy();
    expect(toasts.current()?.text).toBe("hello");
  });
});
