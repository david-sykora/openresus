import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LazyPicture } from "./LazyPicture.js";
import {
  FakeImage,
  FakeObserver,
  installPictureFakes,
  showEverything,
} from "./picture.test-support.js";

import type { PictureSource } from "./pictures.js";

const SIZES = "(min-width: 1100px) 600px, calc(100vw - 120px)";

function source(name: string, subject = name): PictureSource {
  return {
    subject,
    srcset: `/${name}-640.webp 640w, /${name}-1280.webp 1280w`,
    src: `/${name}-640.webp`,
    large: `/${name}-1800.webp`,
    width: 1280,
    height: 800,
  };
}

beforeEach(() => {
  installPictureFakes();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LazyPicture", () => {
  it("LL-29 LN-21 LN-22 asks for no file until the box is in view, then for the srcset of 640 and 1280 only", () => {
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt text" />);
    const image = screen.getByRole("img", { hidden: true });
    expect(image.getAttribute("src")).toBeNull();
    expect(image.getAttribute("srcset")).toBeNull();
    showEverything();
    expect(image.getAttribute("srcset")).toBe("/a-640.webp 640w, /a-1280.webp 1280w");
    expect(image.getAttribute("srcset")).not.toMatch(/1800/u);
    expect(image.getAttribute("src")).toBe("/a-640.webp");
    expect(image.getAttribute("sizes")).toBe(SIZES);
  });

  it("LL-29 LN-21 has an explicit width and height, decoding async and loading lazy, with no eager exception", () => {
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt text" />);
    const image = screen.getByRole("img", { hidden: true });
    expect(image.getAttribute("width")).toBe("1280");
    expect(image.getAttribute("height")).toBe("800");
    expect(image.getAttribute("decoding")).toBe("async");
    expect(image.getAttribute("loading")).toBe("lazy");
    expect(image.getAttribute("alt")).toBe("Alt text");
  });

  it("LL-29 LN-22 stops observing once the box has been in view and does not ask again", () => {
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt" />);
    showEverything();
    expect(FakeObserver.instances[0]?.disconnected).toBe(true);
  });

  it("LL-29 LN-22 shows the picture at once where the browser has no IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt" />);
    expect(screen.getByRole("img", { hidden: true }).getAttribute("src")).toBe("/a-640.webp");
  });

  it("LL-30 LN-23 the picture is transparent until it has loaded, then it is shown", () => {
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt" />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    expect(image.className).not.toContain("imageLoaded");
    fireEvent.load(image);
    expect(image.className).toContain("imageLoaded");
  });

  it("LL-30 LN-23 a picture that fails to load shows its alt text in the box and is not shown", () => {
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt of the picture" />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    fireEvent.error(image);
    expect(screen.getByText("Alt of the picture").getAttribute("aria-hidden")).toBe("true");
    expect(image.className).not.toContain("imageLoaded");
  });

  it("LL-30 LN-20 a changed source loads in the background and replaces the old picture only when it is ready", () => {
    const [current, setCurrent] = createSignal(source("a"));
    render(() => <LazyPicture source={current()} sizes={SIZES} alt="Alt" />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    fireEvent.load(image);
    setCurrent(source("b"));
    // The old picture is still there, and the new file is on its way with the same sizes.
    expect(image.getAttribute("src")).toBe("/a-640.webp");
    expect(image.className).toContain("imageLoaded");
    const fetched = FakeImage.created.at(-1);
    expect(fetched?.srcset).toBe("/b-640.webp 640w, /b-1280.webp 1280w");
    expect(fetched?.sizes).toBe(SIZES);
    fetched?.finish();
    expect(image.getAttribute("src")).toBe("/b-640.webp");
    expect(image.getAttribute("srcset")).toBe("/b-640.webp 640w, /b-1280.webp 1280w");
    expect(image.className).toContain("imageLoaded");
  });

  it("LL-30 LN-20 a new file of the same subject that cannot be fetched leaves the old picture in place (a theme or language toggle)", () => {
    const [current, setCurrent] = createSignal(source("a", "view"));
    render(() => <LazyPicture source={current()} sizes={SIZES} alt="Alt" />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    fireEvent.load(image);
    setCurrent(source("b", "view"));
    FakeImage.created.at(-1)?.fail();
    expect(image.getAttribute("src")).toBe("/a-640.webp");
    expect(image.className).toContain("imageLoaded");
    expect(screen.queryByText("Alt")).toBeNull();
  });

  it("LL-30 LN-23 a new file of another subject that cannot be fetched shows the text alternative of the new subject, not the old picture (an option)", () => {
    const [current, setCurrent] = createSignal({ source: source("a", "c3"), alt: "Alt of C3" });
    render(() => <LazyPicture source={current().source} sizes={SIZES} alt={current().alt} />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    fireEvent.load(image);
    setCurrent({ source: source("b", "l15"), alt: "Alt of L15" });
    expect(screen.queryByText("Alt of L15")).toBeNull();
    FakeImage.created.at(-1)?.fail();
    expect(screen.getByText("Alt of L15").getAttribute("aria-hidden")).toBe("true");
    expect(image.className).not.toContain("imageLoaded");
  });

  it("LL-30 LN-23 a later success of the same subject clears the failure, and so does a return to the picture on screen", () => {
    const [current, setCurrent] = createSignal({ source: source("a", "c3"), alt: "Alt of C3" });
    render(() => <LazyPicture source={current().source} sizes={SIZES} alt={current().alt} />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    fireEvent.load(image);
    setCurrent({ source: source("b", "l15"), alt: "Alt of L15" });
    FakeImage.created.at(-1)?.fail();
    expect(screen.queryByText("Alt of L15")).not.toBeNull();
    // Back to the picture that is on screen: the failure of the other one is over.
    setCurrent({ source: source("a", "c3"), alt: "Alt of C3" });
    expect(screen.queryByText("Alt of L15")).toBeNull();
    expect(image.className).toContain("imageLoaded");
    // The other picture again, now it loads.
    setCurrent({ source: source("b", "l15"), alt: "Alt of L15" });
    FakeImage.created.at(-1)?.finish();
    expect(image.getAttribute("src")).toBe("/b-640.webp");
    expect(screen.queryByText("Alt of L15")).toBeNull();
  });

  it("LL-30 LN-20 a source that changes again before the first has loaded drops the first", () => {
    const [current, setCurrent] = createSignal(source("a"));
    render(() => <LazyPicture source={current()} sizes={SIZES} alt="Alt" />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    setCurrent(source("b"));
    const first = FakeImage.created.at(-1);
    setCurrent(source("c"));
    first?.finish();
    expect(image.getAttribute("src")).toBe("/a-640.webp");
    FakeImage.created.at(-1)?.finish();
    expect(image.getAttribute("src")).toBe("/c-640.webp");
  });

  it("LL-30 LN-20 a source that changes before the box is in view is requested once, as the current one", () => {
    const [current, setCurrent] = createSignal(source("a"));
    render(() => <LazyPicture source={current()} sizes={SIZES} alt="Alt" />);
    setCurrent(source("b"));
    expect(FakeImage.created).toHaveLength(0);
    showEverything();
    expect(screen.getByRole("img", { hidden: true }).getAttribute("src")).toBe("/b-640.webp");
    expect(FakeImage.created).toHaveLength(0);
  });

  it("LL-25 LL-30 says whether its picture is on screen: not while it loads or after it failed, yes once it has loaded", () => {
    render(() => <LazyPicture source={source("a")} sizes={SIZES} alt="Alt" />);
    showEverything();
    const image = screen.getByRole("img", { hidden: true });
    const box = image.parentElement;
    expect(box?.getAttribute("data-loaded")).toBe("false");
    fireEvent.load(image);
    expect(box?.getAttribute("data-loaded")).toBe("true");
    fireEvent.error(image);
    expect(box?.getAttribute("data-loaded")).toBe("false");
  });
});
