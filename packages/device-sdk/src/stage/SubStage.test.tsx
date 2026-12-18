import { cleanup, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { useSubStage } from "./stage-context.js";
import { StageError } from "./stage-error.js";
import { SubStage } from "./SubStage.js";

import type { LayoutRect } from "../layout.js";
import type { SubStageFit } from "./sub-stage-placement.js";
import type { Component } from "solid-js";

const SURFACE = { width: 640, height: 480 } as const;

const ScaleProbe: Component = () => {
  const subStage = useSubStage();
  return (
    <output data-testid="probe">
      {`${String(subStage.scale())}|${String(subStage.surface().width)}x${String(subStage.surface().height)}`}
    </output>
  );
};

const AxisProbe: Component = () => {
  const subStage = useSubStage();
  return (
    <output data-testid="axes">
      {`${String(subStage.scale())}|${String(subStage.scaleX())}|${String(subStage.scaleY())}`}
    </output>
  );
};

afterEach(() => {
  cleanup();
});

describe("SubStage", () => {
  it("gives the surface its logical size and scales it into an area of the same aspect", () => {
    render(() => <SubStage surface={SURFACE} area={{ x: 100, y: 50, width: 1280, height: 960 }} />);
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.width).toBe("640px");
    expect(subStage.style.height).toBe("480px");
    expect(subStage.style.left).toBe("100px");
    expect(subStage.style.top).toBe("50px");
    expect(subStage.style.transform).toBe("scale(2)");
  });

  it("letterboxes horizontally in an area that is wider than the surface", () => {
    render(() => <SubStage surface={SURFACE} area={{ x: 10, y: 20, width: 800, height: 480 }} />);
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.left).toBe("90px");
    expect(subStage.style.top).toBe("20px");
    expect(subStage.style.transform).toBe("scale(1)");
  });

  it("letterboxes vertically in an area that is taller than the surface", () => {
    render(() => <SubStage surface={SURFACE} area={{ x: 10, y: 20, width: 640, height: 600 }} />);
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.left).toBe("10px");
    expect(subStage.style.top).toBe("80px");
  });

  it("exposes its own scale and surface size through a context", () => {
    render(() => (
      <SubStage surface={SURFACE} area={{ x: 0, y: 0, width: 320, height: 240 }}>
        <ScaleProbe />
      </SubStage>
    ));
    expect(screen.getByTestId("probe").textContent).toBe("0.5|640x480");
  });

  it("follows a change of the area", () => {
    const [area, setArea] = createSignal<LayoutRect>({ x: 0, y: 0, width: 640, height: 480 });
    render(() => (
      <SubStage surface={SURFACE} area={area()}>
        <ScaleProbe />
      </SubStage>
    ));
    expect(screen.getByTestId("probe").textContent).toBe("1|640x480");
    setArea({ x: 0, y: 0, width: 1280, height: 960 });
    expect(screen.getByTestId("probe").textContent).toBe("2|640x480");
    expect(screen.getByTestId("sub-stage").style.transform).toBe("scale(2)");
  });

  it("renders its children inside the surface", () => {
    render(() => (
      <SubStage surface={SURFACE} area={{ x: 0, y: 0, width: 640, height: 480 }}>
        <p>{"screen"}</p>
      </SubStage>
    ));
    expect(screen.getByTestId("sub-stage").contains(screen.getByText("screen"))).toBe(true);
  });

  it("rejects an empty area", () => {
    expect(() =>
      render(() => <SubStage surface={SURFACE} area={{ x: 0, y: 0, width: 0, height: 480 }} />),
    ).toThrow(StageError);
  });
});

describe("SubStage fit", () => {
  it("without fit it behaves as contain: a uniform scale, centred, with one scale() argument", () => {
    render(() => (
      <SubStage surface={SURFACE} area={{ x: 10, y: 20, width: 800, height: 480 }}>
        <AxisProbe />
      </SubStage>
    ));
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.left).toBe("90px");
    expect(subStage.style.transform).toBe("scale(1)");
    expect(screen.getByTestId("axes").textContent).toBe("1|1|1");
  });

  it("contain is the same as the default", () => {
    render(() => (
      <SubStage surface={SURFACE} area={{ x: 10, y: 20, width: 800, height: 480 }} fit="contain" />
    ));
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.left).toBe("90px");
    expect(subStage.style.transform).toBe("scale(1)");
  });

  it("fill stretches the surface onto the area with scale(scaleX, scaleY) and the same origin", () => {
    render(() => (
      <SubStage surface={SURFACE} area={{ x: 10, y: 20, width: 1280, height: 480 }} fit="fill">
        <AxisProbe />
      </SubStage>
    ));
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.left).toBe("10px");
    expect(subStage.style.top).toBe("20px");
    expect(subStage.style.width).toBe("640px");
    expect(subStage.style.height).toBe("480px");
    expect(subStage.style.transform).toBe("scale(2, 1)");
    // The context scale for a backing store is the larger axis scale.
    expect(screen.getByTestId("axes").textContent).toBe("2|2|1");
  });

  it("follows a change of fit and of area in the same frame", () => {
    const [fit, setFit] = createSignal<SubStageFit>("contain");
    const [area, setArea] = createSignal<LayoutRect>({ x: 0, y: 0, width: 1280, height: 480 });
    render(() => (
      <SubStage surface={SURFACE} area={area()} fit={fit()}>
        <AxisProbe />
      </SubStage>
    ));
    const subStage = screen.getByTestId("sub-stage");
    expect(subStage.style.transform).toBe("scale(1)");
    expect(subStage.style.left).toBe("320px");
    expect(screen.getByTestId("axes").textContent).toBe("1|1|1");
    setFit("fill");
    expect(subStage.style.transform).toBe("scale(2, 1)");
    expect(subStage.style.left).toBe("0px");
    expect(screen.getByTestId("axes").textContent).toBe("2|2|1");
    setArea({ x: 0, y: 0, width: 640, height: 960 });
    expect(subStage.style.transform).toBe("scale(1, 2)");
    expect(screen.getByTestId("axes").textContent).toBe("2|1|2");
    setFit("contain");
    expect(subStage.style.transform).toBe("scale(1)");
  });

  it("rejects an empty area for fill as for contain", () => {
    expect(() =>
      render(() => (
        <SubStage surface={SURFACE} area={{ x: 0, y: 0, width: 0, height: 480 }} fit="fill" />
      )),
    ).toThrow(StageError);
  });
});

describe("useSubStage", () => {
  it("fails with MISSING_STAGE outside a SubStage", () => {
    let thrown: unknown;
    try {
      useSubStage();
    } catch (error: unknown) {
      // The test inspects the thrown error.
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(StageError);
    expect(thrown instanceof StageError ? thrown.code : undefined).toBe("MISSING_STAGE");
  });
});
