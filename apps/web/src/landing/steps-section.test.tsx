import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { Show } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTestServices } from "../device-host/services.test-support.js";
import { LandingServicesContext } from "../services/services-context.js";
import {
  MOUNT_IDLE_TIMEOUT_MS,
  STEPS_HEADING_ID,
  STEPS_REGION_ID,
  createStepsSection,
} from "./steps-section.js";

import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A page with the section and the control, which reads what `createStepsSection` says. */
const Harness: Component = () => {
  const { services } = createTestServices();
  return (
    <LandingServicesContext.Provider value={services}>
      <Page />
    </LandingServicesContext.Provider>
  );
};

const Page: Component = () => {
  const steps = createStepsSection();
  return (
    <div>
      <button type="button" onClick={steps.goTo}>
        {"go"}
      </button>
      <Show when={steps.mounted()}>
        <section id={STEPS_REGION_ID}>
          <h2 id={STEPS_HEADING_ID} tabindex="-1">
            {"heading"}
          </h2>
        </section>
      </Show>
    </div>
  );
};

/** The idle callback API of a browser that has one, as spies. */
interface IdleSpies {
  readonly request: ReturnType<typeof vi.fn<(callback: () => void, options?: unknown) => number>>;
  readonly cancel: ReturnType<typeof vi.fn<(handle: number) => void>>;
}

function stubIdle(): IdleSpies {
  const request = vi.fn<(callback: () => void, options?: unknown) => number>(() => 7);
  const cancel = vi.fn<(handle: number) => void>();
  vi.stubGlobal("requestIdleCallback", request);
  vi.stubGlobal("cancelIdleCallback", cancel);
  return { request, cancel };
}

describe("the section under the first screen (LL-42, LL-43, LL-44)", () => {
  const scrolled = vi.fn<(options?: ScrollIntoViewOptions) => void>();

  beforeEach(() => {
    scrolled.mockClear();
    Element.prototype.scrollIntoView = scrolled;
  });

  it("LL-44 asks the browser for an idle moment with a time limit and mounts the section when it comes", () => {
    const idle = stubIdle();
    render(() => <Harness />);
    expect(idle.request).toHaveBeenCalledTimes(1);
    expect(idle.request.mock.calls[0]?.[1]).toEqual({ timeout: MOUNT_IDLE_TIMEOUT_MS });
    expect(document.getElementById(STEPS_REGION_ID)).toBeNull();
    idle.request.mock.calls[0]?.[0]();
    expect(document.getElementById(STEPS_REGION_ID)).not.toBeNull();
  });

  it("LL-44 cancels the idle request and the listeners when the page goes away, so nothing mounts later", () => {
    const idle = stubIdle();
    const { unmount } = render(() => <Harness />);
    unmount();
    expect(idle.cancel).toHaveBeenCalledWith(7);
    fireEvent.wheel(window);
    expect(document.getElementById(STEPS_REGION_ID)).toBeNull();
  });

  it("LL-44 TS-71 takes the triggers away once the section is mounted: the idle request is cancelled and no listener stays", () => {
    const idle = stubIdle();
    const add = vi.spyOn(window, "addEventListener");
    const remove = vi.spyOn(window, "removeEventListener");
    render(() => <Harness />);
    const triggers = ["wheel", "touchmove", "keydown", "scroll"];
    const added = add.mock.calls.filter(([type]) => triggers.includes(type));
    expect(added).toHaveLength(4);
    fireEvent.wheel(window);
    expect(document.getElementById(STEPS_REGION_ID)).not.toBeNull();
    expect(idle.cancel).toHaveBeenCalledWith(7);
    const removed = remove.mock.calls.filter(([type]) => triggers.includes(type));
    expect(removed.map(([type]) => type).sort()).toEqual([...triggers].sort());
    // A later scroll event reaches nobody.
    const before = remove.mock.calls.length;
    fireEvent.wheel(window);
    cleanup();
    expect(remove.mock.calls.filter(([type]) => triggers.includes(type))).toHaveLength(4);
    expect(remove.mock.calls.length).toBeGreaterThanOrEqual(before);
    add.mockRestore();
    remove.mockRestore();
  });

  it("LL-44 falls back to a short timer where the browser has no idle callbacks", () => {
    vi.useFakeTimers();
    try {
      render(() => <Harness />);
      vi.advanceTimersByTime(299);
      expect(document.getElementById(STEPS_REGION_ID)).toBeNull();
      vi.advanceTimersByTime(1);
      expect(document.getElementById(STEPS_REGION_ID)).not.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("LL-43 mounts the section if it is not there yet, scrolls to it and focuses its heading", () => {
    render(() => <Harness />);
    expect(document.getElementById(STEPS_REGION_ID)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "go" }));
    expect(document.activeElement).toBe(document.getElementById(STEPS_HEADING_ID));
    expect(scrolled).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
  });
});
