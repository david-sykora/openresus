import { NOTICES_PATH } from "../ui/notices-link.js";
import { WebNoticeError, formatWebNotices, parseBundledPackages } from "./web-notices.js";

import type { FontLicence } from "./web-notices.js";
import type { Plugin } from "vite";

/** The list of the bundled packages that Vite writes; the plugin replaces it with the notices. */
export const PACKAGE_LIST_FILE = "third-party-packages.json";

/** The GPL text of OpenResus, from the folder of the web app. */
const LICENCE_SOURCE = "../../LICENSE";
const LICENCE_OUTPUT = "LICENSE.txt";
const FONT_LICENCE_NAME = "OFL.txt";
const FONT_FILE = /\.(?:ttf|otf|woff2?)$/iu;

/** What the notices need to know about one file of the build. */
export interface BuiltFile {
  readonly type: string;
  readonly fileName: string;
  /** The source files of an asset, relative to the folder of the web app. */
  readonly originalFileNames?: readonly string[];
  /** The content of an asset. */
  readonly source?: string | Uint8Array;
}

/** A text file to add to the build. */
export interface NoticeFile {
  readonly fileName: string;
  readonly source: string;
}

/** Reads a text file; the paths are relative to the folder of the web app. */
export type ReadText = (path: string) => Promise<string>;

/** The source paths of the fonts in the bundle, relative to the folder of the web app. */
function fontSources(files: readonly BuiltFile[]): readonly string[] {
  return files
    .flatMap((file) => (file.type === "asset" ? (file.originalFileNames ?? []) : []))
    .filter((path) => FONT_FILE.test(path))
    .sort();
}

/**
 * Reads the licence beside every bundled font. Fonts with the same licence text share one entry.
 *
 * @param files - The files of the build.
 * @param readText - Reads a source file; it fails when a font has no `OFL.txt` beside it.
 */
async function readFontLicences(
  files: readonly BuiltFile[],
  readText: ReadText,
): Promise<readonly FontLicence[]> {
  const fontsByText = new Map<string, Set<string>>();
  for (const path of fontSources(files)) {
    const slash = path.lastIndexOf("/") + 1;
    const text = await readText(`${path.slice(0, slash)}${FONT_LICENCE_NAME}`);
    const fonts = fontsByText.get(text) ?? new Set<string>();
    fontsByText.set(text, fonts.add(path.slice(slash)));
  }
  return [...fontsByText].map(([text, fonts]) => ({ fonts: [...fonts], text }));
}

/** The text of the package list Vite wrote into the build. */
function packageListOf(files: readonly BuiltFile[]): string {
  const source = files.find((file) => file.fileName === PACKAGE_LIST_FILE)?.source;
  if (source === undefined) {
    throw new WebNoticeError(`Vite wrote no ${PACKAGE_LIST_FILE}; build.license must name it`);
  }
  return typeof source === "string" ? source : new TextDecoder().decode(source);
}

/**
 * Makes the licence files of the web app from the files of the build.
 *
 * @param files - The files of the build, with the package list of Vite.
 * @param readText - Reads a source file.
 * @returns `THIRD-PARTY-NOTICES.txt` and `LICENSE.txt`.
 * @throws WebNoticeError when a bundled package has no licence text.
 */
export async function createNoticeFiles(
  files: readonly BuiltFile[],
  readText: ReadText,
): Promise<readonly NoticeFile[]> {
  const packages = parseBundledPackages(packageListOf(files));
  const fonts = await readFontLicences(files, readText);
  return [
    { fileName: NOTICES_PATH.slice(1), source: formatWebNotices(packages, fonts) },
    { fileName: LICENCE_OUTPUT, source: await readText(LICENCE_SOURCE) },
  ];
}

/**
 * Vite plugin that puts `THIRD-PARTY-NOTICES.txt` (the licences of the bundled packages, fonts
 * and data) and `LICENSE.txt` (the GPL text of OpenResus) into the production build. The build fails when a
 * bundled package or font has no licence text.
 */
export function thirdPartyNotices(): Plugin {
  let root = "";
  return {
    name: "openresus:third-party-notices",
    apply: "build",
    config: () => ({ build: { license: { fileName: PACKAGE_LIST_FILE } } }),
    configResolved(config): void {
      root = config.root;
    },
    generateBundle: {
      // After Vite's own licence plugin, which writes the package list in the same hook.
      order: "post",
      async handler(_options, bundle): Promise<void> {
        const files = await createNoticeFiles(Object.values(bundle), (path) =>
          this.fs.readFile(`${root}/${path}`, { encoding: "utf8" }),
        );
        Reflect.deleteProperty(bundle, PACKAGE_LIST_FILE);
        for (const { fileName, source } of files) {
          this.emitFile({ type: "asset", fileName, source });
        }
      },
    },
  };
}
