import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal, onCleanup } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FixedStage } from "./FixedStage.js";
import { useFixedStage } from "./stage-context.js";
import { StageError } from "./stage-error.js";

import type { StageSize } from "./stage-transform.js";
import type { Component } from "solid-js";

interface ReportedSize {
  readonly width: number;
  readonly height: number;
}

/** A `ResizeObserver` the test drives by hand: it records its target and callback. */
class FakeResizeObserver implements ResizeObserver {
  static readonly instances: FakeResizeObserver[] = [];

  readonly callback: ResizeObserverCallback;
  readonly targets: Element[] = [];
  disconnected = false;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.targets.push(target);
  }

  unobserve(): void {
    // Not used by FixedStage.
  }

  disconnect(): void {
    this.disconnected = true;
  }

  /** Delivers one size notification for the observed host, as a browser does. */
  report(width: number, height: number): void {
    this.reportAll([{ width, height }]);
  }

  /** Delivers several notifications in one callback, oldest first. */
  reportAll(sizes: readonly ReportedSize[]): void {
    const target = this.targets[0];
    if (target === undefined) {
      throw new Error("The observer has no target");
    }
    const entries = sizes.map(({ width, height }): ResizeObserverEntry => ({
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
    }));
    this.callback(entries, this);
  }
}

function latestObserver(): FakeResizeObserver {
  const observer = FakeResizeObserver.instances.at(-1);
  if (observer === undefined) {
    throw new Error("No ResizeObserver was created");
  }
  return observer;
}

/**
 * Where the stage box is: the centring offset as `left` and `top` of the box, then its scale. The offset
 * is not part of the transform and is a whole pixel, so the stage is not resampled (ADR 0026).
 */
function placement(stage: HTMLElement): string {
  return `${stage.style.left} ${stage.style.top} ${stage.style.transform}`;
}

const OrientationProbe: Component = () => (
  <output data-testid="orientation">{useFixedStage().orientation()}</output>
);

const ScaleProbe: Component = () => {
  const stage = useFixedStage();
  return (
    <output data-testid="probe">
      {`${String(stage.transform().scale)}|${String(stage.stage().width)}x${String(stage.stage().height)}`}
    </output>
  );
};

const TransformProbe: Component = () => {
  const stage = useFixedStage();
  return (
    <output data-testid="transform">
      {`${String(stage.transform().scale)}|${String(stage.transform().offsetX)}|${String(stage.transform().offsetY)}|${stage.orientation()}|${String(stage.stage().width)}x${String(stage.stage().height)}`}
    </output>
  );
};

beforeEach(() => {
  FakeResizeObserver.instances.length = 0;
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("FixedStage", () => {
  it("renders a 1920 by 1080 px box", () => {
    render(() => <FixedStage />);
    const stage = screen.getByTestId("fixed-stage");
    expect(stage.style.width).toBe("1920px");
    expect(stage.style.height).toBe("1080px");
  });

  it("observes its host with a ResizeObserver", () => {
    render(() => <FixedStage />);
    const observer = latestObserver();
    expect(observer.targets).toHaveLength(1);
    expect(observer.targets[0]?.contains(screen.getByTestId("fixed-stage"))).toBe(true);
  });

  it("scales the stage to fit when the host is resized", () => {
    render(() => <FixedStage />);
    const stage = screen.getByTestId("fixed-stage");

    latestObserver().report(960, 540);
    expect(placement(stage)).toBe("0px 0px scale(0.5)");

    latestObserver().report(3840, 2160);
    expect(placement(stage)).toBe("0px 0px scale(2)");
  });

  it("centres the stage with letterboxing in both directions", () => {
    render(() => <FixedStage />);
    const stage = screen.getByTestId("fixed-stage");

    latestObserver().report(960, 960);
    expect(placement(stage)).toBe("0px 210px scale(0.5)");

    latestObserver().report(2560, 1080);
    expect(placement(stage)).toBe("320px 0px scale(1)");
  });

  it("places a stage that is narrower than its host on a whole pixel: 1744.17 in 1920 x 1080 gives left 88px", () => {
    render(() => <FixedStage stage={{ width: 1744.17, height: 1080 }} />);
    latestObserver().report(1920, 1080);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("88px 0px scale(1)");
  });

  it("uses the latest entry when several arrive at once", () => {
    render(() => <FixedStage />);
    const observer = latestObserver();
    observer.reportAll([
      { width: 1920, height: 1080 },
      { width: 960, height: 540 },
    ]);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(0.5)");
  });

  it("ignores a notification without entries", () => {
    render(() => <FixedStage />);
    latestObserver().reportAll([]);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(0)");
  });

  it("hides the stage with scale 0 until the host size is known", () => {
    render(() => <FixedStage />);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(0)");
  });

  it("exposes the transform and stage size through a context", () => {
    render(() => (
      <FixedStage>
        <ScaleProbe />
      </FixedStage>
    ));
    expect(screen.getByTestId("probe").textContent).toBe("0|1920x1080");
    latestObserver().report(960, 540);
    expect(screen.getByTestId("probe").textContent).toBe("0.5|1920x1080");
  });

  it("accepts another stage size", () => {
    render(() => (
      <FixedStage stage={{ width: 400, height: 200 }}>
        <ScaleProbe />
      </FixedStage>
    ));
    latestObserver().report(800, 800);
    expect(screen.getByTestId("fixed-stage").style.width).toBe("400px");
    expect(screen.getByTestId("probe").textContent).toBe("2|400x200");
  });

  it("follows a change of the stage size prop", () => {
    const [size, setSize] = createSignal({ width: 400, height: 200 });
    render(() => <FixedStage stage={size()} />);
    latestObserver().report(400, 200);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(1)");
    setSize({ width: 800, height: 400 });
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(0.5)");
  });

  it("renders its children inside the stage box", () => {
    render(() => (
      <FixedStage>
        <p>{"scene"}</p>
      </FixedStage>
    ));
    expect(screen.getByTestId("fixed-stage").contains(screen.getByText("scene"))).toBe(true);
  });

  it("stops observing when it is removed", () => {
    const { unmount } = render(() => <FixedStage />);
    const observer = latestObserver();
    expect(observer.disconnected).toBe(false);
    unmount();
    expect(observer.disconnected).toBe(true);
  });
});

describe("useFixedStage", () => {
  it("fails with MISSING_STAGE outside a FixedStage", () => {
    let thrown: unknown;
    try {
      useFixedStage();
    } catch (error: unknown) {
      // The test inspects the thrown error.
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(StageError);
    expect(thrown instanceof StageError ? thrown.code : undefined).toBe("MISSING_STAGE");
  });
});

const LANDSCAPE_STAGE: StageSize = { width: 1280, height: 720 };
const PORTRAIT_STAGE: StageSize = { width: 390, height: 844 };

/** What the test device of a screen stage counts: how often its scene was created and removed. */
interface SceneCounts {
  created: number;
  disposed: number;
}

/**
 * A scene that draws one rectangle per orientation, the size of the stage in force, and counts
 * its own creation and removal (the test device, no art).
 */
function createScreenScene(counts: SceneCounts): Component {
  return () => {
    counts.created += 1;
    onCleanup(() => {
      counts.disposed += 1;
    });
    const stage = useFixedStage();
    return (
      <div
        data-testid="screen-rect"
        data-orientation={stage.orientation()}
        style={{
          width: `${String(stage.stage().width)}px`,
          height: `${String(stage.stage().height)}px`,
        }}
      />
    );
  };
}

function renderScreen(counts: SceneCounts = { created: 0, disposed: 0 }): void {
  const Scene = createScreenScene(counts);
  render(() => (
    <FixedStage stage={LANDSCAPE_STAGE} portraitStage={PORTRAIT_STAGE}>
      <Scene />
    </FixedStage>
  ));
}

function rectangle(): string {
  const rect = screen.getByTestId("screen-rect");
  return `${rect.dataset["orientation"] ?? ""} ${rect.style.width} ${rect.style.height}`;
}

describe("FixedStage with a portrait stage", () => {
  it("G1-STG-004 uses the landscape stage in a landscape host, scaled min(vw / w, vh / h) and centred", () => {
    renderScreen();
    latestObserver().report(1920, 1080);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(1.5)");
    expect(screen.getByTestId("fixed-stage").style.width).toBe("1280px");
    expect(rectangle()).toBe("landscape 1280px 720px");
    latestObserver().report(1600, 720);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("160px 0px scale(1)");
  });

  it("G1-STG-004 uses the portrait stage in a portrait host, scaled min(vw / w, vh / h) and centred", () => {
    renderScreen();
    latestObserver().report(390, 844);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(1)");
    expect(screen.getByTestId("fixed-stage").style.height).toBe("844px");
    expect(rectangle()).toBe("portrait 390px 844px");
    latestObserver().report(780, 1000);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe(
      "159px 0px scale(1.1848341232227488)",
    );
    latestObserver().report(800, 1688);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("10px 0px scale(2)");
    latestObserver().report(780, 1688);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(2)");
  });

  it("G1-STG-003 uses the landscape stage in a square host and before the host size is known", () => {
    renderScreen();
    expect(rectangle()).toBe("landscape 1280px 720px");
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(0)");
    latestObserver().report(800, 800);
    expect(rectangle()).toBe("landscape 1280px 720px");
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 175px scale(0.625)");
    latestObserver().report(800, 801);
    expect(rectangle()).toBe("portrait 390px 844px");
  });

  it("puts the portrait stage at a whole-pixel offset as the other stages", () => {
    renderScreen();
    latestObserver().report(500, 844);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("55px 0px scale(1)");
    latestObserver().report(501, 844);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("56px 0px scale(1)");
  });

  it("uses stage at every size when there is no portrait stage, and reports landscape", () => {
    render(() => (
      <FixedStage stage={LANDSCAPE_STAGE}>
        <ScaleProbe />
        <OrientationProbe />
      </FixedStage>
    ));
    latestObserver().report(390, 844);
    expect(screen.getByTestId("probe").textContent).toBe("0.3046875|1280x720");
    expect(screen.getByTestId("orientation").textContent).toBe("landscape");
    expect(screen.getByTestId("fixed-stage").style.width).toBe("1280px");
  });

  it("exposes the scale, the stage in force and the orientation through the context", () => {
    render(() => (
      <FixedStage stage={LANDSCAPE_STAGE} portraitStage={PORTRAIT_STAGE}>
        <ScaleProbe />
        <OrientationProbe />
      </FixedStage>
    ));
    latestObserver().report(1280, 720);
    expect(screen.getByTestId("probe").textContent).toBe("1|1280x720");
    expect(screen.getByTestId("orientation").textContent).toBe("landscape");
    latestObserver().report(195, 422);
    expect(screen.getByTestId("probe").textContent).toBe("0.5|390x844");
    expect(screen.getByTestId("orientation").textContent).toBe("portrait");
  });

  it("G1-STG-004 a resize across the square switches stage and orientation at once and keeps the scene mounted", () => {
    const counts: SceneCounts = { created: 0, disposed: 0 };
    renderScreen(counts);
    latestObserver().report(1280, 720);
    const before = screen.getByTestId("screen-rect");
    expect(rectangle()).toBe("landscape 1280px 720px");
    latestObserver().report(720, 1280);
    expect(rectangle()).toBe("portrait 390px 844px");
    expect(screen.getByTestId("screen-rect")).toBe(before);
    latestObserver().report(1280, 720);
    expect(rectangle()).toBe("landscape 1280px 720px");
    expect(screen.getByTestId("screen-rect")).toBe(before);
    expect(counts).toEqual({ created: 1, disposed: 0 });
  });

  it("follows a portrait stage prop that appears and disappears", () => {
    const [portrait, setPortrait] = createSignal<StageSize | undefined>(undefined);
    render(() => (
      <FixedStage
        stage={LANDSCAPE_STAGE}
        {...(portrait() === undefined ? {} : { portraitStage: PORTRAIT_STAGE })}
      >
        <OrientationProbe />
      </FixedStage>
    ));
    latestObserver().report(390, 844);
    expect(screen.getByTestId("orientation").textContent).toBe("landscape");
    setPortrait(PORTRAIT_STAGE);
    expect(screen.getByTestId("orientation").textContent).toBe("portrait");
    expect(screen.getByTestId("fixed-stage").style.width).toBe("390px");
    setPortrait(undefined);
    expect(screen.getByTestId("orientation").textContent).toBe("landscape");
    expect(screen.getByTestId("fixed-stage").style.width).toBe("1280px");
  });
});

describe("FixedStage with a free bar under the portrait stage", () => {
  function renderReserved(reserve: number | undefined, withPortrait = true): void {
    render(() => (
      <FixedStage
        stage={LANDSCAPE_STAGE}
        {...(withPortrait ? { portraitStage: PORTRAIT_STAGE } : {})}
        {...(reserve === undefined ? {} : { portraitReserveBottom: reserve })}
      >
        <ScaleProbe />
        <OrientationProbe />
      </FixedStage>
    ));
  }

  it("DM-20 DM-24 scales the portrait stage into the host minus the bar: 390 x 844 gives 776 / 844 and left 16px", () => {
    renderReserved(68);
    latestObserver().report(390, 844);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe(
      `16px 0px scale(${String(776 / 844)})`,
    );
    latestObserver().report(390, 912);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(1)");
  });

  it("DM-20 a host lower than the bar gives scale 0 and a negative or non-finite reserve is 0", () => {
    renderReserved(68);
    latestObserver().report(30, 60);
    expect(screen.getByTestId("orientation").textContent).toBe("portrait");
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("15px 0px scale(0)");
    cleanup();
    for (const reserve of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
      renderReserved(reserve);
      latestObserver().report(390, 844);
      expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 0px scale(1)");
      cleanup();
    }
  });

  it("DM-21 chooses the orientation from the whole host: 800 x 801 is portrait, 801 x 800 landscape", () => {
    renderReserved(68);
    latestObserver().report(800, 801);
    expect(screen.getByTestId("orientation").textContent).toBe("portrait");
    // The area above the bar (800 x 733) is wider than tall, the orientation does not follow it.
    expect(screen.getByTestId("fixed-stage").style.width).toBe("390px");
    latestObserver().report(801, 800);
    expect(screen.getByTestId("orientation").textContent).toBe("landscape");
    expect(screen.getByTestId("fixed-stage").style.width).toBe("1280px");
  });

  it("DM-21 changes nothing in landscape: the transform and the box equal those of a stage without the prop", () => {
    for (const [width, height] of [
      [1280, 720],
      [1920, 1080],
      [800, 800],
      [1600, 720],
    ] as const) {
      renderReserved(68);
      latestObserver().report(width, height);
      const withBar = `${placement(screen.getByTestId("fixed-stage"))}|${screen.getByTestId("probe").textContent}`;
      cleanup();
      renderReserved(undefined);
      latestObserver().report(width, height);
      const without = `${placement(screen.getByTestId("fixed-stage"))}|${screen.getByTestId("probe").textContent}`;
      cleanup();
      expect(withBar).toBe(without);
    }
  });

  it("DM-21 ignores the reserve without a portrait stage, at a portrait host too", () => {
    renderReserved(68, false);
    latestObserver().report(390, 844);
    expect(screen.getByTestId("probe").textContent).toBe("0.3046875|1280x720");
    expect(screen.getByTestId("orientation").textContent).toBe("landscape");
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 312px scale(0.3046875)");
  });

  it("DM-22 reports the scale, the offsets and the stage in force through the context", () => {
    render(() => (
      <FixedStage stage={LANDSCAPE_STAGE} portraitStage={PORTRAIT_STAGE} portraitReserveBottom={68}>
        <TransformProbe />
      </FixedStage>
    ));
    latestObserver().report(390, 844);
    expect(screen.getByTestId("transform").textContent).toBe(
      `${String(776 / 844)}|16|0|portrait|390x844`,
    );
    latestObserver().report(1280, 720);
    expect(screen.getByTestId("transform").textContent).toBe("1|0|0|landscape|1280x720");
  });

  it("DM-22 a resize across the square keeps the scene mounted and follows the prop", () => {
    const [reserve, setReserve] = createSignal(68);
    render(() => (
      <FixedStage
        stage={LANDSCAPE_STAGE}
        portraitStage={PORTRAIT_STAGE}
        portraitReserveBottom={reserve()}
      >
        <TransformProbe />
      </FixedStage>
    ));
    latestObserver().report(390, 912);
    const probe = screen.getByTestId("transform");
    expect(probe.textContent).toBe("1|0|0|portrait|390x844");
    latestObserver().report(720, 1280);
    latestObserver().report(1280, 720);
    latestObserver().report(390, 912);
    expect(screen.getByTestId("transform")).toBe(probe);
    setReserve(0);
    expect(placement(screen.getByTestId("fixed-stage"))).toBe("0px 34px scale(1)");
  });
});
