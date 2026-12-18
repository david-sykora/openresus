import { vi } from "vitest";

/** An image object the code under test created: what it asked for, and a way to finish its download. */
export class FakeImage {
  public static readonly created: FakeImage[] = [];
  public sizes = "";
  public srcset = "";
  public src = "";
  public onload: (() => void) | null = null;
  public onerror: (() => void) | null = null;

  public constructor() {
    FakeImage.created.push(this);
  }

  /** The download ends well. */
  public finish(): void {
    this.onload?.();
  }

  /** The download fails. */
  public fail(): void {
    this.onerror?.();
  }
}

/** An observer of intersections that a test drives: nothing is in view until `show` says so. */
export class FakeObserver implements IntersectionObserver {
  public readonly root = null;
  public readonly rootMargin = "0px";
  public readonly scrollMargin = "0px";
  public readonly thresholds: readonly number[] = [0];
  public static readonly instances: FakeObserver[] = [];
  public disconnected = false;
  private readonly callback: IntersectionObserverCallback;
  private readonly targets: Element[] = [];

  public constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    FakeObserver.instances.push(this);
  }

  public observe(target: Element): void {
    this.targets.push(target);
  }

  public disconnect(): void {
    this.disconnected = true;
  }

  public unobserve(): void {
    // Not used by the code under test.
  }

  public takeRecords(): IntersectionObserverEntry[] {
    return [];
  }

  /** Everything that is observed scrolls into view. */
  public show(): void {
    const entries = this.targets.map((target): IntersectionObserverEntry => ({
      isIntersecting: true,
      target,
      boundingClientRect: target.getBoundingClientRect(),
      intersectionRatio: 1,
      intersectionRect: target.getBoundingClientRect(),
      rootBounds: null,
      time: 0,
    }));
    this.callback(entries, this);
  }
}

/** Replaces `Image` and `IntersectionObserver` with the fakes for one test. */
export function installPictureFakes(): void {
  FakeImage.created.length = 0;
  FakeObserver.instances.length = 0;
  vi.stubGlobal("Image", FakeImage);
  vi.stubGlobal("IntersectionObserver", FakeObserver);
}

/** Scrolls every observed box into view. */
export function showEverything(): void {
  for (const observer of [...FakeObserver.instances]) {
    observer.show();
  }
}
