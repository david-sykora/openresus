import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { checkInfo } from "./picture-check.js";
import {
  DEVICE_IDS,
  DEVICE_WIDTHS,
  SCREEN_DEVICE_IDS,
  VIEW_ASPECT,
  allPictures,
  deviceFileName,
  viewPictures,
} from "./picture-set.js";
import { readSet } from "./read-set.js";

/** The committed set the landing page shows. */
const COMMITTED_SET = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "apps",
  "web",
  "src",
  "landing",
  "pictures",
);

describe("the committed landing picture set", () => {
  it("holds exactly the 100 pictures of the set (90 view pictures in three languages and 10 device pictures) and nothing else", async () => {
    const files = await readdir(COMMITTED_SET);
    expect([...files].sort()).toEqual(
      allPictures()
        .map((spec) => spec.fileName)
        .sort(),
    );
  });

  it("holds none of the pictures nothing shows", async () => {
    const files = await readdir(COMMITTED_SET);
    for (const gone of ["monitor-c3-device-manual", "monitor-l15-screen", "monitor-c3-screen"]) {
      expect(files.filter((name) => name.startsWith(gone))).toEqual([]);
    }
  });

  it("every picture has its width, every view its 16 to 10 height, and every file is within the limit of its width", async () => {
    const set = await readSet(COMMITTED_SET);
    for (const spec of allPictures()) {
      const info = set.find((entry) => entry.fileName === spec.fileName);
      expect(info, spec.fileName).toBeDefined();
      if (info !== undefined) {
        expect(() => checkInfo(spec, info), spec.fileName).not.toThrow();
      }
    }
  });

  it("SX-83 holds the 18 pictures of the setup page: two themes, three languages and three widths, each in 16 to 10 and within the limit of its width", async () => {
    const set = await readSet(COMMITTED_SET);
    const setup = viewPictures("session-setup");
    expect(setup).toHaveLength(18);
    expect(setup.map((spec) => spec.fileName)).toContain("session-setup-light-cs-1280.webp");
    for (const spec of setup) {
      const info = set.find((entry) => entry.fileName === spec.fileName);
      expect(info, spec.fileName).toBeDefined();
      expect(info?.width, spec.fileName).toBe(spec.width);
      expect(info?.height, spec.fileName).toBe(
        (spec.width * VIEW_ASPECT.height) / VIEW_ASPECT.width,
      );
      expect(info?.bytes ?? Number.POSITIVE_INFINITY, spec.fileName).toBeLessThanOrEqual(
        spec.maxBytes,
      );
    }
  });

  it("the limits are 35, 90 and 160 kB for views, 60 and 120 kB for devices", () => {
    const limits = new Map(
      allPictures().map((spec) => [`${spec.kind}-${String(spec.width)}`, spec.maxBytes]),
    );
    expect(Object.fromEntries(limits)).toEqual({
      "view-640": 35_000,
      "view-1280": 90_000,
      "view-1800": 160_000,
      "device-640": 60_000,
      "device-1280": 120_000,
    });
  });

  it("the front of every device with art has a transparent background in both widths", async () => {
    const set = await readSet(COMMITTED_SET);
    for (const device of DEVICE_IDS.filter((id) => !SCREEN_DEVICE_IDS.includes(id))) {
      for (const width of DEVICE_WIDTHS) {
        const name = deviceFileName(device, width);
        expect(set.find((entry) => entry.fileName === name)?.alpha, name).toBe(true);
      }
    }
  });

  it("the two pictures of MonitorG1 are its screen: opaque, 640 x 360 and 1280 x 720, not framed in a housing", async () => {
    const set = await readSet(COMMITTED_SET);
    expect(
      DEVICE_WIDTHS.map((width) => {
        const entry = set.find((candidate) => candidate.fileName === deviceFileName("g1", width));
        return [entry?.width, entry?.height, entry?.alpha];
      }),
    ).toEqual([
      [640, 360, false],
      [1280, 720, false],
    ]);
  });

  it("LN-21 the sizes that the landing page declares for the device pictures are those of the 1280 px files", async () => {
    const source = await readFile(join(COMMITTED_SET, "..", "pictures.ts"), "utf8");
    const set = await readSet(COMMITTED_SET);
    const declared = new Map(
      [
        ...source.matchAll(
          /case "(c3|l15|b8|d3|g1)":\s+return \{ width: MEDIUM_WIDTH, height: (\d+) \}/gu,
        ),
      ].map((match) => [match[1], Number(match[2])]),
    );
    expect([...declared.keys()].sort()).toEqual([...DEVICE_IDS].sort());
    for (const device of DEVICE_IDS) {
      const file = set.find((entry) => entry.fileName === `monitor-${device}-device-1280.webp`);
      expect(declared.get(device), device).toBe(file?.height);
      expect(file?.width, device).toBe(1280);
    }
  });

  it("every file is a RIFF WebP file", async () => {
    for (const picture of await readSet(COMMITTED_SET)) {
      const bytes = await readFile(join(COMMITTED_SET, picture.fileName));
      expect(bytes.subarray(0, 4).toString("ascii"), picture.fileName).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString("ascii"), picture.fileName).toBe("WEBP");
    }
  });
});
