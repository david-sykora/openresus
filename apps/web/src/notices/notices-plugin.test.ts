import { describe, expect, it } from "vitest";

import { PACKAGE_LIST_FILE, createNoticeFiles, thirdPartyNotices } from "./notices-plugin.js";

import type { BuiltFile } from "./notices-plugin.js";

const PACKAGES = JSON.stringify([
  { name: "one", version: "1.0.0", identifier: "MIT", text: "MIT TEXT" },
]);

const SOURCES: ReadonlyMap<string, string> = new Map([
  ["../../LICENSE", "GPL TEXT"],
  ["../../devices/a/fonts/OFL.txt", "OFL TEXT"],
  ["../../devices/b/fonts/OFL.txt", "OFL TEXT"],
]);

function readText(path: string): Promise<string> {
  const text = SOURCES.get(path);
  return text === undefined
    ? Promise.reject(new Error(`no such file: ${path}`))
    : Promise.resolve(text);
}

function font(...originalFileNames: readonly string[]): BuiltFile {
  return { type: "asset", fileName: "assets/font-abc.ttf", originalFileNames };
}

const PACKAGE_LIST: BuiltFile = { type: "asset", fileName: PACKAGE_LIST_FILE, source: PACKAGES };

describe("createNoticeFiles", () => {
  it("SE-07 makes the notices and the GPL text, with one entry for fonts that share a licence", async () => {
    const files = await createNoticeFiles(
      [
        { type: "chunk", fileName: "assets/app.js" },
        PACKAGE_LIST,
        font("../../devices/a/fonts/Same.ttf", "../../devices/b/fonts/Same.ttf"),
        font("../../devices/b/fonts/Other.ttf"),
        { type: "asset", fileName: "assets/picture.webp", originalFileNames: ["src/p.webp"] },
      ],
      readText,
    );
    expect(files.map((file) => file.fileName)).toEqual(["THIRD-PARTY-NOTICES.txt", "LICENSE.txt"]);
    expect(files[0]?.source).toContain("one 1.0.0");
    expect(files[0]?.source).toContain("Fonts: Other.ttf, Same.ttf\n");
    expect(files[0]?.source.split("OFL TEXT")).toHaveLength(2);
    expect(files[1]?.source).toBe("GPL TEXT");
  });

  it("SE-07 reads a package list that the bundler holds as bytes", async () => {
    const list = { ...PACKAGE_LIST, source: new TextEncoder().encode(PACKAGES) };
    const files = await createNoticeFiles([list], readText);
    expect(files[0]?.source).toContain("MIT TEXT");
  });

  it("SE-07 fails for a font without a licence beside it", async () => {
    const files = [PACKAGE_LIST, font("../../devices/c/fonts/New.woff2")];
    await expect(createNoticeFiles(files, readText)).rejects.toThrow(
      "../../devices/c/fonts/OFL.txt",
    );
  });

  it("SE-07 fails when Vite wrote no package list", async () => {
    await expect(createNoticeFiles([], readText)).rejects.toThrow(PACKAGE_LIST_FILE);
  });

  it("SE-07 the plugin runs in production builds only", () => {
    expect(thirdPartyNotices().apply).toBe("build");
  });
});
