import { describe, expect, it } from "vitest";

import FONT_CSS from "./screen/fonts.module.css?raw";

const ASSET_DOC_FILES = import.meta.glob<string>("../../../docs/assets.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const ASSETS_DOC = Object.values(ASSET_DOC_FILES).join("");

/** The faces of D3-SCR-116 with the SHA-256 the official release gives; the files of MonitorB8, byte for byte. */
const FONT_HASHES: Readonly<Record<string, string>> = {
  "NotoSans-ExtraCondensedBold.ttf":
    "6557ab3033b1bfb42882484b15e9f802731354d9c222b6abd884488061ce8be3",
  "NotoSans-CondensedMedium.ttf":
    "f77b058861b9e63d18782e46787f6570a7968aacdf299cbd481a998658a71876",
  "NotoSans-CondensedBold.ttf": "3d07c9a3b52211e579de0a08447bf7cddc312ec9fa09a09c36d81eaa92d4bef3",
};

/** The face of each `@font-face` rule of the stylesheet. */
const FACE_FAMILIES: readonly (readonly [string, string])[] = [
  ["OpenResus D3 Value", "NotoSans-ExtraCondensedBold.ttf"],
  ["OpenResus D3 Text", "NotoSans-CondensedBold.ttf"],
  ["OpenResus D3 Message", "NotoSans-CondensedMedium.ttf"],
];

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

/** The section of docs/assets.md that describes MonitorD3, up to the next `###` heading. */
function monitorD3Section(): string {
  const start = ASSETS_DOC.indexOf("### MonitorD3 (");
  const end = ASSETS_DOC.indexOf("\n### ", start + 1);
  return ASSETS_DOC.slice(start, end);
}

/** The section of docs/assets.md that describes MonitorB8 (its fonts table has the same hashes). */
function monitorB8Section(): string {
  const start = ASSETS_DOC.indexOf("### MonitorB8 (");
  const end = ASSETS_DOC.indexOf("\n### ", start + 1);
  return ASSETS_DOC.slice(start, end);
}

describe("MonitorD3 fonts", () => {
  it("D3-SCR-116 bundles the three Noto Sans faces unmodified from release NotoSans-v2.015", async () => {
    expect(Object.keys(FONT_HASHES)).toHaveLength(3);
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      const bytes = bytesOf(FONT_DATA_URLS, file);
      expect(bytes.length, file).toBeGreaterThan(100_000);
      expect(await sha256(bytes), file).toBe(hash);
    }
    expect(Object.keys(FONT_DATA_URLS)).toHaveLength(3);
  });

  it("D3-SCR-116 ships the OFL licence file of the same archive", () => {
    const licence = Object.values(LICENCE_FILES).join("");
    expect(licence).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("D3-SCR-116 uses the two faces of MonitorB8 byte for byte and the ExtraCondensed face of MonitorL15: docs/assets.md records the same hashes", () => {
    const b8 = monitorB8Section();
    const d3 = monitorD3Section();
    const l15 = ASSETS_DOC.slice(
      ASSETS_DOC.indexOf("### MonitorL15 ("),
      ASSETS_DOC.indexOf("### MonitorC3 ("),
    );
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      expect(d3, file).toContain(hash);
      expect(file === "NotoSans-ExtraCondensedBold.ttf" ? l15 : b8, file).toContain(hash);
    }
    expect(b8).not.toContain(FONT_HASHES["NotoSans-ExtraCondensedBold.ttf"]);
  });

  it("D3-SCR-116 records the file, hash, release and licence of every face and the art in docs/assets.md", () => {
    const section = monitorD3Section();
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      expect(section, file).toContain(`fonts/${file}`);
      expect(section, file).toContain(hash);
    }
    expect(section).toContain("NotoSans-v2.015");
    expect(section).toContain("SIL Open Font License 1.1");
    expect(section).toContain("layout.svg");
    expect(section).toContain("device-front.svg");
    expect(section).toContain("data-text");
  });

  it("D3-SCR-116 declares the three faces with their files in fonts.module.css", () => {
    for (const file of Object.keys(FONT_HASHES)) {
      expect(FONT_CSS, file).toContain(`url("../../assets/fonts/${file}")`);
    }
    expect(FONT_CSS.match(/@font-face/gu)).toHaveLength(3);
    expect(FONT_CSS).not.toMatch(/https?:/u);
  });

  it.each(FACE_FAMILIES)("declares the family %s for the file %s", (family, file) => {
    const rule = FONT_CSS.split("@font-face").find((part) => part.includes(`"${family}"`)) ?? "";
    expect(rule).toContain(`url("../../assets/fonts/${file}")`);
    expect(rule).toContain("font-display: block;");
  });

  it("D3-SCR-116 declares the 29 type classes of D3-SCR-089 to D3-SCR-115, D3-SCR-126 and D3-SCR-127 after the three faces (typography.test.ts checks each against 02)", () => {
    const sizes = FONT_CSS.match(/^ {2}font-size: \d+px;$/gmu) ?? [];
    expect(sizes).toHaveLength(29);
  });
});
