import { describe, expect, it } from "vitest";

import FONT_CSS from "./screen/fonts.module.css?raw";

const ASSET_DOC_FILES = import.meta.glob<string>("../../../docs/assets.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const ASSETS_DOC = Object.values(ASSET_DOC_FILES).join("");

/** The ExtraCondensed Bold face that MonitorL15 bundles and MonitorB8 does not. */
const EXTRA_CONDENSED_HASH = "6557ab3033b1bfb42882484b15e9f802731354d9c222b6abd884488061ce8be3";

/** The faces of B8-SCR-114 with the SHA-256 the official release gives. */
const FONT_HASHES: Readonly<Record<string, string>> = {
  "NotoSans-CondensedMedium.ttf":
    "f77b058861b9e63d18782e46787f6570a7968aacdf299cbd481a998658a71876",
  "NotoSans-CondensedBold.ttf": "3d07c9a3b52211e579de0a08447bf7cddc312ec9fa09a09c36d81eaa92d4bef3",
};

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
/** The type classes of B8-SCR-096 to B8-SCR-113 with the em (px) of their row and the face they use. */
const TYPE_CLASSES: readonly (readonly [string, number, string])[] = [
  ["valueXL", 140, "OpenResus B8 Text"],
  ["valueL", 92, "OpenResus B8 Text"],
  ["valueM", 73, "OpenResus B8 Text"],
  ["valueS", 55, "OpenResus B8 Text"],
  ["valueXS", 39, "OpenResus B8 Text"],
  ["valueSecondary", 31, "OpenResus B8 Text"],
  ["time", 28, "OpenResus B8 Text"],
  ["menuTitle", 20, "OpenResus B8 Text"],
  ["waveLabel", 18, "OpenResus B8 Text"],
  ["winLabel", 17, "OpenResus B8 Text"],
  ["infoText", 17, "OpenResus B8 Text"],
  ["key", 17, "OpenResus B8 Text"],
  ["tab", 17, "OpenResus B8 Text"],
  ["field", 17, "OpenResus B8 Text"],
  ["button", 17, "OpenResus B8 Text"],
  ["waveSub", 14, "OpenResus B8 Text"],
  ["message", 18, "OpenResus B8 Message"],
  ["list", 15, "OpenResus B8 Message"],
];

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

/** The section of docs/assets.md that describes MonitorB8, up to the next `###` heading. */
function monitorB8Section(): string {
  const start = ASSETS_DOC.indexOf("### MonitorB8 (");
  const end = ASSETS_DOC.indexOf("\n### ", start + 1);
  return ASSETS_DOC.slice(start, end);
}

/** The declarations that apply to a class: the bodies of the rules whose selector list names it. */
function declarationsOf(className: string): string {
  const rules = FONT_CSS.replace(/\/\*[\s\S]*?\*\//gu, "").split("}");
  return rules
    .map((rule) => rule.split("{"))
    .filter(([selectors]) =>
      (selectors ?? "").split(",").some((selector) => selector.trim() === `.${className}`),
    )
    .map(([, body]) => body ?? "")
    .join("\n");
}

describe("MonitorB8 fonts", () => {
  it("B8-SCR-114 bundles the two Noto Sans faces unmodified from release NotoSans-v2.015 and no ExtraCondensed file", async () => {
    expect(Object.keys(FONT_HASHES)).toHaveLength(2);
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      const bytes = bytesOf(FONT_DATA_URLS, file);
      expect(bytes.length, file).toBeGreaterThan(100_000);
      expect(await sha256(bytes), file).toBe(hash);
    }
    expect(Object.keys(FONT_DATA_URLS)).toHaveLength(2);
    expect(Object.keys(FONT_DATA_URLS).some((path) => path.includes("ExtraCondensed"))).toBe(false);
  });

  it("ships the OFL licence file of the same archive", () => {
    const licence = Object.values(LICENCE_FILES).join("");
    expect(licence).toContain("SIL OPEN FONT LICENSE Version 1.1");
  });

  it("reuses the Condensed Medium face of MonitorL15 byte for byte and names no ExtraCondensed file: docs/assets.md records the same hash for both", () => {
    const l15Section = ASSETS_DOC.slice(
      ASSETS_DOC.indexOf("### MonitorL15 ("),
      ASSETS_DOC.indexOf("### MonitorC3 ("),
    );
    expect(l15Section).toContain(EXTRA_CONDENSED_HASH);
    expect(l15Section).toContain(FONT_HASHES["NotoSans-CondensedMedium.ttf"]);
    expect(l15Section).not.toContain(FONT_HASHES["NotoSans-CondensedBold.ttf"]);
    const section = monitorB8Section();
    expect(section).not.toContain(EXTRA_CONDENSED_HASH);
    expect(section).not.toContain("fonts/NotoSans-ExtraCondensedBold.ttf");
  });

  it("records the file, hash, release and licence of every face in docs/assets.md", () => {
    const section = monitorB8Section();
    for (const [file, hash] of Object.entries(FONT_HASHES)) {
      expect(section, file).toContain(`fonts/${file}`);
      expect(section, file).toContain(hash);
    }
    expect(section).toContain("NotoSans-v2.015");
    expect(section).toContain("SIL Open Font License 1.1");
    expect(section).toContain("layout.svg");
    expect(section).toContain("device-front.svg");
  });

  it("B8-SCR-114 declares the two faces with their files in fonts.module.css", () => {
    for (const file of Object.keys(FONT_HASHES)) {
      expect(FONT_CSS, file).toContain(`url("../../assets/fonts/${file}")`);
    }
    expect(FONT_CSS.match(/@font-face/gu)).toHaveLength(2);
    expect(FONT_CSS).not.toMatch(/https?:/u);
  });

  it.each(TYPE_CLASSES)(
    "B8-SCR-096 to B8-SCR-113 declares the type class %s with font size %i px in the face %s",
    (name, size, face) => {
      const declarations = declarationsOf(name);
      expect(declarations).toContain(`font-family: "${face}"`);
      expect(declarations).toContain(`font-size: ${String(size)}px;`);
    },
  );

  it("B8-SCR-114 the value classes are set in OpenResus B8 Text (Condensed Bold)", () => {
    expect(declarationsOf("valueXL")).toContain('font-family: "OpenResus B8 Text"');
    expect(FONT_CSS).not.toContain("OpenResus B8 Value");
  });

  it("uses the weights of the faces: Bold for texts and values, Medium for messages and lists", () => {
    expect(declarationsOf("valueXL")).toContain("font-weight: 700;");
    expect(declarationsOf("time")).toContain("font-weight: 700;");
    expect(declarationsOf("list")).toContain("font-weight: 500;");
    expect(declarationsOf("base")).toContain('font-family: "OpenResus B8 Text"');
  });
});
