import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { useOfflineDescription } from "./use-offline-description.js";

import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
});

/** Lets the observer of the document run. */
async function settle(): Promise<void> {
  await Promise.resolve();
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });
}

interface Mounted {
  readonly setLost: (lost: boolean) => void;
  readonly setLate: (shown: boolean) => void;
}

function mount(): Mounted {
  const [lost, setLost] = createSignal(false);
  const [late, setLate] = createSignal(false);
  const Page: Component = () => {
    useOfflineDescription(lost, "bar");
    return (
      <div>
        <button type="button" id="off" disabled>
          {"Off"}
        </button>
        <button type="button" id="on">
          {"On"}
        </button>
        <button type="button" id="own" disabled aria-describedby="mine">
          {"Own"}
        </button>
        <div role="slider" id="slider" aria-disabled="true" tabindex="-1" />
        {late() ? (
          <button type="button" id="late" disabled>
            {"Late"}
          </button>
        ) : null}
      </div>
    );
  };
  render(() => <Page />);
  return { setLost, setLate };
}

function describedBy(id: string): string | null {
  return document.getElementById(id)?.getAttribute("aria-describedby") ?? null;
}

describe("MX-85 the bar as the description of the disabled controls", () => {
  it("MX-85 describes nothing while the connection is up", () => {
    mount();
    expect(describedBy("off")).toBeNull();
    expect(describedBy("slider")).toBeNull();
  });

  it("MX-85 names the bar on every disabled control and on a control that says it is disabled, and on no enabled one", () => {
    const { setLost } = mount();
    setLost(true);
    expect(describedBy("off")).toBe("bar");
    expect(describedBy("slider")).toBe("bar");
    expect(describedBy("on")).toBeNull();
  });

  it("MX-85 keeps a description a control has of its own", () => {
    const { setLost } = mount();
    setLost(true);
    expect(describedBy("own")).toBe("mine");
    setLost(false);
    expect(describedBy("own")).toBe("mine");
  });

  it("MX-85 keeps a description that a component set on a control while the connection was down", () => {
    const { setLost } = mount();
    setLost(true);
    document.getElementById("off")?.setAttribute("aria-describedby", "error-text");
    setLost(false);
    expect(describedBy("off")).toBe("error-text");
    expect(document.getElementById("off")?.hasAttribute("data-offline-description")).toBe(false);
  });

  it("MX-85 describes a disabled control that appears while the connection is down", async () => {
    const { setLost, setLate } = mount();
    setLost(true);
    setLate(true);
    await settle();
    expect(describedBy("late")).toBe("bar");
  });

  it("MX-85 describes a control that becomes disabled while the connection is down", async () => {
    const { setLost } = mount();
    setLost(true);
    document.getElementById("on")?.setAttribute("disabled", "");
    await settle();
    expect(describedBy("on")).toBe("bar");
  });

  it("MX-85 takes the descriptions it set away when the connection is back", () => {
    const { setLost } = mount();
    setLost(true);
    setLost(false);
    expect(describedBy("off")).toBeNull();
    expect(describedBy("slider")).toBeNull();
  });
});
