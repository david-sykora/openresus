import { describe, expect, it } from "vitest";

const ASSET_DOC_FILES = import.meta.glob<string>("../../../docs/assets.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const ASSETS_DOC = Object.values(ASSET_DOC_FILES).join("");

/** The faces of C3-SCR-094 and the folder they are bundled in. */
const FONT_FILES = [
  "NotoSans-Regular.ttf",
  "NotoSans-Bold.ttf",
  "NotoSans-ExtraCondensedBold.ttf",
] as const;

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
  query: "?raw",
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

/** The section of docs/assets.md that describes MonitorC3, up to the next `###` heading. */
function monitorC3Section(): string {
  const start = ASSETS_DOC.indexOf("### MonitorC3 (");
  const end = ASSETS_DOC.indexOf("\n### ", start + 1);
  return ASSETS_DOC.slice(start, end);
}

describe("MonitorC3 fonts", () => {
  it("C3-SCR-094 bundles the Noto Sans Regular, Bold and ExtraCondensed Bold faces with the licence", () => {
    for (const file of FONT_FILES) {
      expect(bytesOf(FONT_DATA_URLS, file).length, file).toBeGreaterThan(100_000);
    }
    expect(Object.values(LICENCE_FILES).join("")).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("C3-SCR-094 records the SHA-256 of every font file in docs/assets.md", async () => {
    const section = monitorC3Section();
    for (const file of FONT_FILES) {
      expect(section, file).toContain(`fonts/${file}`);
      expect(section, file).toContain(await sha256(bytesOf(FONT_DATA_URLS, file)));
    }
  });

  it("C3-SCR-094 reuses the ExtraCondensed Bold face of the first device unchanged", async () => {
    // The hash that docs/assets.md records for the file of MonitorL15 is the one of the copy.
    const l15Section = ASSETS_DOC.slice(
      ASSETS_DOC.indexOf("### MonitorL15 ("),
      ASSETS_DOC.indexOf("### MonitorC3 ("),
    );
    expect(l15Section).toContain(
      await sha256(bytesOf(FONT_DATA_URLS, "NotoSans-ExtraCondensedBold.ttf")),
    );
  });

  it("C3-SCR-094 records the source release and the licence of the new faces", () => {
    const section = monitorC3Section();
    expect(section).toContain("NotoSans-v2.015");
    expect(section).toContain("SIL Open Font License 1.1");
  });
});

describe("MonitorC3 asset documentation", () => {
  it("lists the corrected layout, the fonts and the voice prompt sounds of MonitorC3", () => {
    const section = monitorC3Section();
    expect(section).toContain("layout.svg");
    expect(section).toContain("button_a5");
    expect(section).toContain("led_jogdial");
    expect(section).toContain("monitor_area");
    expect(section).toContain("sounds/voice-press-analyse.mp3");
    expect(section).toContain("sounds/voice-assess-heart-rhythm.mp3");
  });
});
