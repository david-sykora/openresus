import { cleanup, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId } from "./screen.test-support.js";
import { ScreenText, widthTransformOf } from "./ScreenText.js";

import type { TextAnchor } from "./ScreenText.js";
import type { TypeClass } from "./typography.js";

afterEach(cleanup);

/** The English label that is wider than its slot (OQ-2426). */
const LABEL = "Multif. PVCs Window";

/** The `fitWidth` prop of a width that may be missing. */
interface FitProps {
  readonly fitWidth?: number;
}

/** The props of a width: none while it is missing, as the screen gives them. */
function fitProps(width: number | undefined): FitProps {
  return width === undefined ? {} : { fitWidth: width };
}

/** A font set that counts its listeners, so a test sees when the text follows `fitWidth`. */
class CountingFaces extends EventTarget {
  listeners = 0;

  override addEventListener(...args: Parameters<EventTarget["addEventListener"]>): void {
    this.listeners += 1;
    super.addEventListener(...args);
  }

  override removeEventListener(...args: Parameters<EventTarget["removeEventListener"]>): void {
    this.listeners -= 1;
    super.removeEventListener(...args);
  }
}

describe("MonitorD3 screen text", () => {
  it("OQ-2426 UI-34 the listener for a loaded face follows fitWidth: none without a width, one once a width is given later, none again when it goes", () => {
    const measured = { width: 100 };
    Object.defineProperty(SVGElement.prototype, "getComputedTextLength", {
      configurable: true,
      value: (): number => measured.width,
    });
    const faces = new CountingFaces();
    Object.defineProperty(document, "fonts", { configurable: true, value: faces });
    try {
      const [width, setWidth] = createSignal<number | undefined>(undefined);
      const root = render(() => (
        <svg>
          <ScreenText
            typeClass="menuItem"
            x={0}
            y={10}
            fill="#fff"
            {...fitProps(width())}
            testId="text"
          >
            {LABEL}
          </ScreenText>
        </svg>
      )).container;
      expect(faces.listeners).toBe(0);
      setWidth(156);
      expect(faces.listeners).toBe(1);
      expect(byTestId(root, "text").hasAttribute("textLength")).toBe(false);
      measured.width = 200;
      faces.dispatchEvent(new Event("loadingdone"));
      // 156 px at the message face scale 0.94 (D3-SCR-121): the text length is 156 / 0.94.
      expect(Number(byTestId(root, "text").getAttribute("textLength"))).toBeCloseTo(156 / 0.94, 6);
      setWidth(undefined);
      expect(faces.listeners).toBe(0);
      expect(byTestId(root, "text").hasAttribute("textLength")).toBe(false);
    } finally {
      // The stubs are only for this test: jsdom has no text measurement and no font set.
      Reflect.deleteProperty(SVGElement.prototype, "getComputedTextLength");
      Reflect.deleteProperty(document, "fonts");
    }
  });

  it.each([
    ["valueXL", 0.78, "start", 100, "matrix(0.78 0 0 1 22 0)"],
    ["valueM", 0.78, "middle", 391.5, "matrix(0.78 0 0 1 86.13 0)"],
    ["energyLarge", 0.78, "middle", 387, "matrix(0.78 0 0 1 85.14 0)"],
    ["runtime", 0.78, "start", 21, "matrix(0.78 0 0 1 4.62 0)"],
    ["valueL", 0.78, "end", 790, "matrix(0.78 0 0 1 173.8 0)"],
    ["softKey", 0.94, "middle", 515, "matrix(0.94 0 0 1 30.9 0)"],
    ["dateTime", 0.94, "start", 12, "matrix(0.94 0 0 1 0.72 0)"],
  ] as const satisfies readonly (readonly [TypeClass, number, TextAnchor, number, string])[])(
    "D3-SCR-121 %s is drawn with matrix(s 0 0 1 x(1-s) 0) about its anchor (%s, %s at x %s) and keeps x, y and text-anchor",
    (typeClass, scale, anchor, x, transform) => {
      const root = render(() => (
        <svg>
          <ScreenText typeClass={typeClass} x={x} y={40} fill="#fff" anchor={anchor} testId="text">
            120
          </ScreenText>
        </svg>
      )).container;
      const text = byTestId(root, "text");
      expect(text.getAttribute("transform")).toBe(transform);
      expect(text.getAttribute("transform")).toBe(widthTransformOf(scale, x));
      expect([
        text.getAttribute("x"),
        text.getAttribute("y"),
        text.getAttribute("text-anchor"),
      ]).toEqual([String(x), "40", anchor]);
    },
  );

  it("D3-SCR-121 the anchor stays fixed under the transform: the point x maps to x for every scale", () => {
    for (const scale of [0.78, 0.94]) {
      for (const x of [0, 12, 391.5, 799]) {
        const numbers =
          (widthTransformOf(scale, x) ?? "").match(/-?\d+\.?\d*/gu)?.map(Number) ?? [];
        const [a, , , , e] = numbers;
        expect((a ?? Number.NaN) * x + (e ?? Number.NaN)).toBeCloseTo(x, 3);
      }
    }
    expect(widthTransformOf(1, 100)).toBeUndefined();
  });

  it("D3-SCR-121 a text of the bold text face keeps its width: no transform", () => {
    const root = render(() => (
      <svg>
        <ScreenText typeClass="menuTitle" x={50} y={20} fill="#fff" testId="text">
          {LABEL}
        </ScreenText>
      </svg>
    )).container;
    expect(byTestId(root, "text").hasAttribute("transform")).toBe(false);
  });

  it("D3-SCR-121 D3-SCR-027 a text with a clip id is wrapped in a group that carries the clip, and the transform stays on the text, so the cut is not scaled", () => {
    const root = render(() => (
      <svg>
        <ScreenText typeClass="topMessage" x={30} y={20} fill="#fff" clipId="cut" testId="text">
          {LABEL}
        </ScreenText>
      </svg>
    )).container;
    const text = byTestId(root, "text");
    expect(text.hasAttribute("clip-path")).toBe(false);
    expect(text.getAttribute("transform")).toBe("matrix(0.94 0 0 1 1.8 0)");
    expect(text.parentElement?.tagName).toBe("g");
    expect(text.parentElement?.getAttribute("clip-path")).toBe("url(#cut)");
    expect(text.parentElement?.hasAttribute("transform")).toBe(false);
  });

  it("D3-SCR-121 a text without a clip id is not wrapped", () => {
    const root = render(() => (
      <svg>
        <ScreenText typeClass="topMessage" x={30} y={20} fill="#fff" testId="text">
          {LABEL}
        </ScreenText>
      </svg>
    )).container;
    expect(byTestId(root, "text").parentElement?.tagName).toBe("svg");
  });

  it("D3-SCR-121 OQ-2426 fitWidth compares the drawn width (computed length x scale) with the limit: a text that fits is not narrowed, a wider one gets textLength = limit / scale", () => {
    Object.defineProperty(SVGElement.prototype, "getComputedTextLength", {
      configurable: true,
      value: (): number => 160,
    });
    try {
      const drawn = (limit: number): Element => {
        const root = render(() => (
          <svg>
            <ScreenText
              typeClass="menuItem"
              x={0}
              y={10}
              fill="#fff"
              fitWidth={limit}
              testId="text"
            >
              {LABEL}
            </ScreenText>
          </svg>
        )).container;
        return byTestId(root, "text");
      };
      // 160 x 0.94 = 150.4 px drawn.
      expect(drawn(151).hasAttribute("textLength")).toBe(false);
      cleanup();
      expect(drawn(150.4).hasAttribute("textLength")).toBe(false);
      cleanup();
      const narrowed = drawn(150);
      expect(Number(narrowed.getAttribute("textLength"))).toBeCloseTo(150 / 0.94, 6);
      expect(narrowed.getAttribute("lengthAdjust")).toBe("spacingAndGlyphs");
    } finally {
      // The stub is only for this test: jsdom has no text measurement of its own.
      Reflect.deleteProperty(SVGElement.prototype, "getComputedTextLength");
    }
  });
});
