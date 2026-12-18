import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createIntentPreloader, preloadPicture } from "./picture-preload.js";
import { FakeImage, installPictureFakes } from "./picture.test-support.js";

import type { PictureSource } from "./pictures.js";

const SOURCE: PictureSource = {
  subject: "view",
  srcset: "/a-640.webp 640w, /a-1280.webp 1280w",
  src: "/a-640.webp",
  large: "/a-1800.webp",
  width: 1280,
  height: 800,
};

beforeEach(() => {
  installPictureFakes();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("preloadPicture", () => {
  it("LN-22 asks for the srcset the image will have, with its sizes, and for nothing else", () => {
    preloadPicture(SOURCE, "600px", () => undefined);
    expect(FakeImage.created).toHaveLength(1);
    expect(FakeImage.created[0]?.srcset).toBe(SOURCE.srcset);
    expect(FakeImage.created[0]?.sizes).toBe("600px");
    expect(FakeImage.created[0]?.srcset).not.toMatch(/1800/u);
  });

  it("LN-20 calls back when the file has loaded and not when it failed", () => {
    const ready = vi.fn();
    preloadPicture(SOURCE, "600px", ready);
    FakeImage.created[0]?.fail();
    expect(ready).not.toHaveBeenCalled();
    FakeImage.created[0]?.finish();
    expect(ready).toHaveBeenCalledOnce();
  });

  it("LN-23 calls the failure back when the file cannot be fetched, and not after the interest is dropped", () => {
    const failed = vi.fn();
    const drop = preloadPicture(SOURCE, "600px", () => undefined, failed);
    FakeImage.created[0]?.fail();
    expect(failed).toHaveBeenCalledOnce();
    const second = vi.fn();
    const dropSecond = preloadPicture(SOURCE, "600px", () => undefined, second);
    dropSecond();
    FakeImage.created[1]?.fail();
    expect(second).not.toHaveBeenCalled();
    drop();
  });

  it("LN-20 does not call back once the interest is dropped", () => {
    const ready = vi.fn();
    const drop = preloadPicture(SOURCE, "600px", ready);
    drop();
    FakeImage.created[0]?.finish();
    expect(ready).not.toHaveBeenCalled();
  });
});

describe("createIntentPreloader", () => {
  it("LL-28 LN-22 fetches a picture once however often the option is hovered or focused", () => {
    const fetchOnIntent = createIntentPreloader();
    fetchOnIntent(SOURCE, "600px");
    fetchOnIntent(SOURCE, "600px");
    expect(FakeImage.created).toHaveLength(1);
    fetchOnIntent({ ...SOURCE, srcset: "/b-640.webp 640w" }, "600px");
    expect(FakeImage.created).toHaveLength(2);
  });
});
