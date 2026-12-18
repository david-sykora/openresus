import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { webpFile } from "./image-fixtures.test-support.js";
import { LandingPicturesError } from "./landing-pictures-error.js";
import { readSet } from "./read-set.js";

describe("readSet", () => {
  let directory = "";

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), "landing-pictures-"));
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("lists the WebP files with their size, sorted by name, and ignores other files", async () => {
    await writeFile(join(directory, "b.webp"), webpFile("lossy", { width: 30, height: 40 }, 80));
    await writeFile(join(directory, "a.webp"), webpFile("extended", { width: 10, height: 20 }, 70));
    await writeFile(join(directory, "notes.txt"), "not a picture");
    expect(await readSet(directory)).toEqual([
      { fileName: "a.webp", bytes: 70, width: 10, height: 20, alpha: false },
      { fileName: "b.webp", bytes: 80, width: 30, height: 40, alpha: false },
    ]);
  });

  it("an empty folder is an empty set", async () => {
    expect(await readSet(directory)).toEqual([]);
  });

  it("a .webp file that is not a WebP image fails with the tool's error", async () => {
    await writeFile(join(directory, "broken.webp"), "plain text, long enough to have a header....");
    await expect(readSet(directory)).rejects.toThrow(LandingPicturesError);
  });

  it("a folder that does not exist fails", async () => {
    await expect(readSet(join(directory, "missing"))).rejects.toThrow(/ENOENT/u);
  });
});
