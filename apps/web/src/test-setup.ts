/**
 * An inert `ResizeObserver` for tests that render a `FixedStage`: jsdom has none.
 * Tests that need to drive sizes stub their own observer over this one.
 */
class InertResizeObserver implements ResizeObserver {
  observe(): void {
    // Never reports a size: the stage stays at its initial scale.
  }

  unobserve(): void {
    // Nothing is observed.
  }

  disconnect(): void {
    // Nothing is observed.
  }
}

globalThis.ResizeObserver = InertResizeObserver;
