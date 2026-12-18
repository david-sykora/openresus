import { describe, expect, it } from "vitest";

import FONT_CSS from "./screen/fonts.module.css?raw";

const DOC_FILES = import.meta.glob<string>(
  ["../../../docs/assets.md", "../../../docs/sounds.md", "../../../docs/architecture/overview.md"],
  { query: "?raw", import: "default", eager: true },
);

/** The text of a document of the repository by its file name. */
function docText(name: string): string {
  return Object.entries(DOC_FILES).find(([path]) => path.endsWith(`/${name}`))?.[1] ?? "";
}

/** The faces of G1-SCR-010 with the SHA-256 of the files of MonitorC3 they are byte copies of. */
const FONT_HASHES: Readonly<Record<string, string>> = {
  "NotoSans-Regular.ttf": "f3961a9cde016d41a4879aecda1474d3a36d6bf54fa0e4643de029cc2248b0e8",
  "NotoSans-Bold.ttf": "87cb2d84472a7d66da659ee47b6cdb9552326e8c128245231f191b6ac72529d9",
};

/** The hash of the licence text of the Noto release, the same file in every device. */
const LICENCE_HASH = "cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a";

/**
 * The font files as inlined `data:` URLs (Vite `?inline`): the test cannot read files itself,
 * because device code takes no Node built-ins.
 */
const FONT_DATA_URLS = import.meta.glob<string>("../assets/fonts/*.ttf", {
  query: "?inline",
  import: "default",
  eager: true,
});
const LICENCE_FILES = import.meta.glob<string>("../assets/fonts/OFL.txt", {
  query: "?inline",
  import: "default",
  eager: true,
});
const ART_FILES = import.meta.glob<string>("../assets/*.{svg,webp,png,mp3,ogg}", {
  query: "?url",
  import: "default",
  eager: true,
});

/** The bytes of the file with this name in a glob result of `?inline` imports. */
function bytesOf(files: Readonly<Record<string, string>>, name: string): Uint8Array<ArrayBuffer> {
  const dataUrl = Object.entries(files).find(([path]) => path.endsWith(`/${name}`))?.[1] ?? "";
  const binary = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function sha256(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The section of a document from a heading to the next heading of the same depth. */
function section(text: string, heading: string, depth: string): string {
  const start = text.indexOf(heading);
  const end = text.indexOf(`\n${depth} `, start + 1);
  return start < 0 ? "" : text.slice(start, end < 0 ? undefined : end);
}

describe("MonitorG1 fonts and assets", () => {
  it("G1-SCR-010 the package bundles the two Noto Sans faces as byte copies of the files of MonitorC3", async () => {
    expect(Object.keys(FONT_HASHES)).toHaveLength(2);
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      const bytes = bytesOf(FONT_DATA_URLS, file);
      expect(bytes.length, file).toBeGreaterThan(100_000);
      expect(await sha256(bytes), file).toBe(hash);
    }
    expect(Object.keys(FONT_DATA_URLS)).toHaveLength(2);
  });

  it("G1-SCR-010 the package ships the OFL licence file of the same archive", async () => {
    const licence = bytesOf(LICENCE_FILES, "OFL.txt");
    expect(await sha256(licence)).toBe(LICENCE_HASH);
    expect(new TextDecoder().decode(licence)).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("G1-SCR-010 UI-06 the font sheet declares one family with the two faces of the package", () => {
    expect(FONT_CSS).toContain('font-family: "OpenResus G1"');
    expect(FONT_CSS).toContain("NotoSans-Regular.ttf");
    expect(FONT_CSS).toContain("NotoSans-Bold.ttf");
  });

  it("G1-STG-001 the device has no front art, layout or picture in its assets folder", () => {
    expect(Object.keys(ART_FILES)).toEqual([]);
  });

  it("G1-SCR-010 G1-STG-001 docs/assets.md says that MonitorG1 bundles the two Noto Sans faces with their hashes, has no art and no voice files", () => {
    const text = section(docText("assets.md"), "### MonitorG1 (", "###");
    expect(text).toContain("devices/monitor-g1/assets/");
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      expect(text).toContain(file);
      expect(text).toContain(hash);
    }
    expect(text).toContain("fonts/OFL.txt");
    expect(text).toContain("no `device-front.svg`");
    expect(text).toContain("no voice files");
    expect(text).toContain("silent");
  });

  it("G1-ECG-010 docs/sounds.md says that MonitorG1 is silent and has no voice files and no sound files", () => {
    const text = section(docText("sounds.md"), "## MonitorG1", "##");
    expect(text).toContain("silent");
    expect(text).toContain("no voice files");
    expect(text).toContain("never calls the audio service");
  });

  it("docs/architecture/overview.md lists the package in the layout and the dependency diagram", () => {
    const text = docText("overview.md");
    expect(text).toContain("monitor-g1/");
    expect(text).toContain("g1[devices/monitor-g1] --> deviceSdk");
    expect(text).toContain("g1 --> protocol");
    expect(text).toContain("g1 --> i18n");
    expect(text).toContain('web -->|"via device registry only"| g1');
  });
});
