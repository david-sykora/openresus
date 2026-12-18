import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FixedStage } from "./FixedStage.js";

/** A `ResizeObserver` that never reports: these tests do not need a size. */
class SilentResizeObserver implements ResizeObserver {
  observe(): void {
    // Nothing to observe: the stage size is not part of these tests.
  }

  unobserve(): void {
    // Not used by FixedStage.
  }

  disconnect(): void {
    // Nothing to release.
  }
}

/** Dispatches a cancelable `contextmenu` on an element and reports whether it was cancelled. */
function contextMenuCancelled(target: Element): boolean {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

/** The accessible name of the control inside the stage; a test name, not a user-visible text. */
const KEY_NAME = "key";

function renderStageWithButton(): HTMLElement {
  render(() => (
    <FixedStage>
      <button type="button" aria-label={KEY_NAME} />
    </FixedStage>
  ));
  return screen.getByRole("button", { name: KEY_NAME });
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", SilentResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("FixedStage touch gestures", () => {
  it("TI-04 cancels the context menu of an element inside the stage", () => {
    expect(contextMenuCancelled(renderStageWithButton())).toBe(true);
  });

  it("TI-04 cancels the context menu of the host itself", () => {
    const stage = renderStageWithButton().closest("[data-testid='fixed-stage']");
    const host = stage?.parentElement;
    if (host === null || host === undefined) {
      throw new Error("The stage has no host");
    }
    expect(contextMenuCancelled(host)).toBe(true);
  });

  it("TI-04 leaves a context menu outside the stage alone", () => {
    renderStageWithButton();
    const outside = document.createElement("p");
    document.body.append(outside);
    expect(contextMenuCancelled(outside)).toBe(false);
    outside.remove();
  });

  it("TI-04 does not stop the event: a listener above the host still receives it", () => {
    const button = renderStageWithButton();
    const received: string[] = [];
    const listener = (event: Event): void => {
      received.push(event.type);
    };
    document.addEventListener("contextmenu", listener);
    contextMenuCancelled(button);
    document.removeEventListener("contextmenu", listener);
    expect(received).toEqual(["contextmenu"]);
  });

  it("TI-04 pointer, click and key events of a control inside the stage still reach it and are not cancelled", () => {
    const button = renderStageWithButton();
    const received: string[] = [];
    for (const type of ["pointerdown", "click", "keydown"]) {
      button.addEventListener(type, (event) => {
        received.push(`${event.type}:${String(event.defaultPrevented)}`);
      });
    }
    button.dispatchEvent(new Event("pointerdown", { bubbles: true, cancelable: true }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    button.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: " " }),
    );
    expect(received).toEqual(["pointerdown:false", "click:false", "keydown:false"]);
  });
});
