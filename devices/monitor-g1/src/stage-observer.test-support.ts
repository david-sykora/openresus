import { vi } from "vitest";

/** What a test does to the host size the stage observes. */
export interface HostSizeControl {
  /** Delivers one size notification to every observer, as a browser does after a resize. */
  readonly report: (width: number, height: number) => void;
}

/** A `ResizeObserver` that remembers what it observes, so the test can notify it. */
class DrivenResizeObserver implements ResizeObserver {
  readonly callback: ResizeObserverCallback;
  readonly targets: Element[] = [];

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(target: Element): void {
    this.targets.push(target);
  }

  unobserve(): void {
    // Not used by FixedStage.
  }

  disconnect(): void {
    // The test ends the observers by unmounting.
  }
}

function entryOf(target: Element, width: number, height: number): ResizeObserverEntry {
  return {
    target,
    contentRect: {
      x: 0,
      y: 0,
      width,
      height,
      top: 0,
      left: 0,
      right: width,
      bottom: height,
      toJSON: (): unknown => ({}),
    },
    borderBoxSize: [],
    contentBoxSize: [],
    devicePixelContentBoxSize: [],
  };
}

/**
 * Replaces the inert `ResizeObserver` of the test setup with one the test drives by hand. Call
 * `vi.unstubAllGlobals()` after the test.
 *
 * @returns The control that reports a host size.
 */
export function stubHostSize(): HostSizeControl {
  const observers: DrivenResizeObserver[] = [];
  vi.stubGlobal(
    "ResizeObserver",
    class extends DrivenResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        super(callback);
        observers.push(this);
      }
    },
  );
  return {
    report: (width: number, height: number): void => {
      if (observers.length === 0) {
        throw new Error("No element is observed");
      }
      for (const observer of observers) {
        const [target] = observer.targets;
        if (target !== undefined) {
          observer.callback([entryOf(target, width, height)], observer);
        }
      }
    },
  };
}
