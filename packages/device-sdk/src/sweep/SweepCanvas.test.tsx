import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";

import { FixedStageContext, SubStageContext } from "../stage/stage-context.js";
import { PixelSurface } from "./pixel-surface.test-support.js";
import { SweepError } from "./sweep-error.js";
import { createTestConfig, evenFrames } from "./sweep-fixtures.test-support.js";
import { SweepCanvas } from "./SweepCanvas.js";

import type { FrameScheduler } from "./frame-scheduler.js";
import type { SweepConfig } from "./sweep-types.js";
import type { Component } from "solid-js";

const ORIGIN = 1000;

/** A surface that also lists every point the trace is drawn through, in logical px. */
class LoggingSurface extends PixelSurface {
  readonly points: string[] = [];

  override lineTo(x: number, y: number): void {
    this.points.push(`${String(x)},${String(y)}`);
    super.lineTo(x, y);
  }
}

/** A frame trigger the test fires by hand. */
class ManualScheduler implements FrameScheduler {
  private readonly pending = new Map<number, () => void>();
  private nextHandle = 1;

  request(callback: () => void): number {
    const handle = this.nextHandle;
    this.nextHandle += 1;
    this.pending.set(handle, callback);
    return handle;
  }

  cancel(handle: number): void {
    this.pending.delete(handle);
  }

  /** Runs the callbacks that are pending now (new requests wait for the next call). */
  fire(): void {
    const callbacks = [...this.pending.values()];
    this.pending.clear();
    for (const callback of callbacks) {
      callback();
    }
  }

  pendingCount(): number {
    return this.pending.size;
  }
}

const originalGetContext = Object.getOwnPropertyDescriptor(
  HTMLCanvasElement.prototype,
  "getContext",
);
let surfaces: LoggingSurface[] = [];

/** Gives every canvas a software surface of its backing size, read when the context is requested. */
function installSurfaces(): void {
  surfaces = [];
  Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
    configurable: true,
    writable: true,
    value: function getContext(this: HTMLCanvasElement): LoggingSurface {
      const surface = new LoggingSurface(1000, 300);
      surfaces.push(surface);
      return surface;
    },
  });
}

function latestSurface(): LoggingSurface {
  const surface = surfaces.at(-1);
  if (surface === undefined) {
    throw new Error("No canvas asked for a context");
  }
  return surface;
}

function canvas(): HTMLCanvasElement {
  const element = screen.getByTestId("sweep-canvas");
  if (!(element instanceof HTMLCanvasElement)) {
    throw new Error("The sweep canvas is not a canvas element");
  }
  return element;
}

interface Scales {
  readonly stage: () => number;
  readonly sub: () => number;
  /** Device pixels per CSS px; 1 when left out. */
  readonly ratio?: () => number;
}

/** A sweep inside a stage and a sub-stage whose scales the test sets. */
function renderInStage(
  config: SweepConfig,
  clock: FakeClock,
  scheduler: FrameScheduler,
  scales: Scales,
): void {
  const Scene: Component = () => (
    <FixedStageContext.Provider
      value={{
        transform: () => ({ scale: scales.stage(), offsetX: 0, offsetY: 0 }),
        stage: () => ({ width: 1920, height: 1080 }),
        orientation: () => "landscape",
      }}
    >
      <SubStageContext.Provider
        value={{
          scale: scales.sub,
          scaleX: scales.sub,
          scaleY: scales.sub,
          surface: () => ({ width: 640, height: 480 }),
        }}
      >
        <SweepCanvas
          config={config}
          clock={clock}
          scheduler={scheduler}
          devicePixelRatio={scales.ratio?.() ?? 1}
        />
      </SubStageContext.Provider>
    </FixedStageContext.Provider>
  );
  render(() => <Scene />);
}

function steady(value: number): Scales {
  return { stage: () => value, sub: () => 1 };
}

beforeEach(() => {
  installSurfaces();
});

afterEach(() => {
  cleanup();
  if (originalGetContext === undefined) {
    Reflect.deleteProperty(HTMLCanvasElement.prototype, "getContext");
  } else {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", originalGetContext);
  }
});

describe("SweepCanvas", () => {
  it("places the canvas at the rectangle, sized in logical px", () => {
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), new ManualScheduler(), steady(1));
    const element = canvas();
    expect(element.style.left).toBe("10px");
    expect(element.style.top).toBe("20px");
    expect(element.style.width).toBe("200px");
    expect(element.style.height).toBe("60px");
  });

  it("sizes the backing store as logical size x stage scale x sub-stage scale x pixel ratio", () => {
    const scales: Scales = { stage: () => 1.25, sub: () => 2, ratio: () => 1.5 };
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), new ManualScheduler(), scales);
    expect(canvas().width).toBe(750);
    expect(canvas().height).toBe(225);
  });

  it("uses a factor of 1 outside a stage and a sub-stage", () => {
    render(() => (
      <SweepCanvas
        config={createTestConfig()}
        clock={createFakeClock(ORIGIN)}
        scheduler={new ManualScheduler()}
        devicePixelRatio={1}
      />
    ));
    expect(canvas().width).toBe(200);
    expect(canvas().height).toBe(60);
  });

  it("reads the device pixel ratio of the browser when none is given", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    try {
      render(() => (
        <SweepCanvas
          config={createTestConfig()}
          clock={createFakeClock(ORIGIN)}
          scheduler={new ManualScheduler()}
        />
      ));
      expect(canvas().width).toBe(400);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("recreates the backing store when the stage scale changes", () => {
    const [stage, setStage] = createSignal(1);
    const scheduler = new ManualScheduler();
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), scheduler, { stage, sub: () => 1 });
    expect(canvas().width).toBe(200);
    setStage(2);
    scheduler.fire();
    expect(canvas().width).toBe(400);
    expect(canvas().height).toBe(120);
  });

  it("recreates the backing store when the sub-stage scale changes", () => {
    const [sub, setSub] = createSignal(1);
    const scheduler = new ManualScheduler();
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), scheduler, { stage: () => 1, sub });
    setSub(0.5);
    scheduler.fire();
    expect(canvas().width).toBe(100);
  });

  it("recreates the backing store when the device pixel ratio changes", () => {
    const [ratio, setRatio] = createSignal(1);
    const scheduler = new ManualScheduler();
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), scheduler, {
      stage: () => 1,
      sub: () => 1,
      ratio,
    });
    expect(canvas().width).toBe(200);
    setRatio(3);
    scheduler.fire();
    expect(canvas().width).toBe(600);
  });

  it("draws on a frame for the time of the injected clock, not on its own", () => {
    const clock = createFakeClock(ORIGIN);
    const scheduler = new ManualScheduler();
    renderInStage(createTestConfig(), clock, scheduler, steady(1));
    const before = latestSurface().count();
    clock.advanceBy(1000);
    expect(latestSurface().count()).toBe(before);
    scheduler.fire();
    expect(latestSurface().count()).toBeGreaterThan(before);
    expect(scheduler.pendingCount()).toBe(1);
  });

  it("asks for the next frame after every frame", () => {
    const scheduler = new ManualScheduler();
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), scheduler, steady(1));
    for (let frame = 0; frame < 3; frame += 1) {
      expect(scheduler.pendingCount()).toBe(1);
      scheduler.fire();
    }
    expect(scheduler.pendingCount()).toBe(1);
  });

  it("stops asking for frames when it is removed", () => {
    const scheduler = new ManualScheduler();
    renderInStage(createTestConfig(), createFakeClock(ORIGIN), scheduler, steady(1));
    cleanup();
    expect(scheduler.pendingCount()).toBe(0);
  });

  it("draws identical pixels for two frame schedules that end at the same time", () => {
    const end = ORIGIN + 5500;
    const finalPixels = (times: readonly number[]): readonly string[] => {
      const clock = createFakeClock(times[0] ?? ORIGIN);
      const scheduler = new ManualScheduler();
      renderInStage(createTestConfig(), clock, scheduler, {
        stage: () => 1.25,
        sub: () => 1,
        ratio: () => 1.2,
      });
      for (const time of times.slice(1)) {
        clock.advanceTo(time);
        scheduler.fire();
      }
      const rows = latestSurface().rows();
      cleanup();
      return rows.slice(0, 90).map((row) => row.slice(0, 300));
    };
    const smooth = finalPixels(evenFrames(ORIGIN, end, 16));
    const irregular = finalPixels([
      ORIGIN,
      ORIGIN + 70,
      ORIGIN + 2300,
      ORIGIN + 2301,
      ORIGIN + 4500,
      end,
    ]);
    expect(irregular).toEqual(smooth);
    expect(smooth.join("")).toContain("#");
  });

  it("L15-SCR-061 places the trace by the sweep speed, whatever the stage scale", () => {
    const pointsAtScale = (scale: number): readonly string[] => {
      const clock = createFakeClock(ORIGIN);
      const scheduler = new ManualScheduler();
      renderInStage(createTestConfig(), clock, scheduler, steady(scale));
      clock.advanceTo(ORIGIN + 1000);
      scheduler.fire();
      const points = [...latestSurface().points];
      cleanup();
      return points;
    };
    const small = pointsAtScale(0.5);
    const large = pointsAtScale(3);
    expect(small.length).toBeGreaterThan(100);
    expect(large).toEqual(small);
  });

  it("OQ-208 draws the dashed baseline of a disconnected channel", () => {
    renderInStage(
      createTestConfig({ disconnected: true }),
      createFakeClock(ORIGIN),
      new ManualScheduler(),
      steady(1),
    );
    const rows = latestSurface().rows().slice(0, 60);
    const baselineRows = rows.filter((row) => row.includes("#"));
    expect(baselineRows.length).toBeGreaterThan(0);
    expect(baselineRows.length).toBeLessThanOrEqual(2);
  });

  it("throws a SweepError when the browser gives no 2D context", () => {
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      writable: true,
      value: function getContext(): null {
        return null;
      },
    });
    expect(() => {
      render(() => (
        <SweepCanvas
          config={createTestConfig()}
          clock={createFakeClock(ORIGIN)}
          scheduler={new ManualScheduler()}
          devicePixelRatio={1}
        />
      ));
    }).toThrow(SweepError);
  });

  it("redraws the whole sweep when it gets a new configuration object", () => {
    const [config, setConfig] = createSignal(createTestConfig());
    const clock = createFakeClock(ORIGIN + 1000);
    const scheduler = new ManualScheduler();
    render(() => (
      <SweepCanvas config={config()} clock={clock} scheduler={scheduler} devicePixelRatio={1} />
    ));
    const first = latestSurface().count();
    scheduler.fire();
    expect(latestSurface().count()).toBe(first);
    setConfig(createTestConfig({ colour: "#ff0000" }));
    scheduler.fire();
    expect(latestSurface().count()).toBe(first);
    expect(latestSurface().points.length).toBeGreaterThan(0);
  });
});
