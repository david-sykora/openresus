import { z } from "zod";

/**
 * Error that stops the web build when its third-party notices would be incomplete. It does not
 * extend `AppError`: Vite loads this file with its configuration, where the workspace packages,
 * which are TypeScript sources, cannot be imported.
 */
export class WebNoticeError extends Error {
  override readonly name = "WebNoticeError";
}

/** The licence of the font files of the bundle. */
export interface FontLicence {
  /** The file names of the fonts, without a folder. */
  readonly fonts: readonly string[];
  /** The licence text with its copyright line. */
  readonly text: string;
}

/** One entry of the JSON file that Vite writes with `build.license`. */
const BundledPackageSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  identifier: z.string().optional(),
  text: z.string().optional(),
});

const BundledPackagesSchema = z.array(BundledPackageSchema);

/** A package in the web bundle, with the licence text Vite found. */
export type WebPackage = z.infer<typeof BundledPackageSchema>;

const RULE = "=".repeat(80);

const INTRODUCTION = `THIRD-PARTY NOTICES OF THE OPENRESUS WEB APP

The files of this web app contain the packages, fonts and data below. The entry of a package names
its version and its licence, and gives the licence text; the entry of the fonts gives their licence
text; the entry of the data names the sources, the licence and the changes. OpenResus itself is
licensed under GPL-3.0-only; the text is in the file LICENSE.txt beside this one.`;

/**
 * The attribution that CC BY 4.0 asks for. The waveforms in the bundle hold values computed from
 * these datasets. The facts are those of `docs/assets.md` ("Third-party data and texts") and of
 * `docs/architecture/twelve-lead.md` (section 10), which are in no build.
 */
const DATA_ENTRY = `${RULE}
Data: aggregate per-lead ECG statistics
Licence: CC-BY-4.0, https://creativecommons.org/licenses/by/4.0/

Some target values of the simulated 12-lead ECG are computed from these datasets:

- Wagner P, Strodthoff N, Bousseljot R, Samek W, Schaeffter T. PTB-XL, a large publicly available
  electrocardiography dataset (version 1.0.3). PhysioNet 2022, https://doi.org/10.13026/kfzx-aw45
- Strodthoff N et al. PTB-XL+, a comprehensive electrocardiographic feature dataset (version 1.0.1).
  PhysioNet 2023, https://doi.org/10.13026/g6h6-7g88
- Goldberger AL et al. PhysioBank, PhysioToolkit and PhysioNet. Circulation 2000;101:e215

Changes: cohorts selected, percentiles computed for each lead, four columns converted from
microvolts to millivolts. The web app contains no record of the datasets.`;

/** Vite takes one licence file of a package and no `NOTICE` file, which Apache-2.0 asks to pass on. */
const NEEDS_NOTICE_FILE = /apache/iu;

/**
 * Reads the list of bundled packages that Vite writes with `build.license`.
 *
 * @param json - The content of the file.
 * @throws WebNoticeError when the content is not such a list.
 */
export function parseBundledPackages(json: string): readonly WebPackage[] {
  const parsed = BundledPackagesSchema.safeParse(JSON.parse(json));
  if (!parsed.success) {
    throw new WebNoticeError(z.prettifyError(parsed.error));
  }
  return parsed.data;
}

function normalise(text: string): string {
  return text.replaceAll("\r\n", "\n").trim();
}

function isIncomplete(item: WebPackage): boolean {
  return normalise(item.text ?? "") === "" || NEEDS_NOTICE_FILE.test(item.identifier ?? "");
}

function packageEntry(item: WebPackage): string {
  return `${RULE}\n${item.name} ${item.version}\nLicence: ${item.identifier ?? "see the text"}\n\n${normalise(item.text ?? "")}`;
}

function fontEntry(licence: FontLicence): string {
  return `${RULE}\nFonts: ${[...licence.fonts].sort().join(", ")}\nLicence: OFL-1.1\n\n${normalise(licence.text)}`;
}

/**
 * Writes the text of `THIRD-PARTY-NOTICES.txt` of the web app. The same input always gives the same
 * text: it holds no date and no path. The attribution of the data is always in it.
 *
 * @param packages - The packages of the bundle, in the order of the file.
 * @param fonts - The licences of the bundled fonts.
 * @returns The file text.
 * @throws WebNoticeError when a package has no licence text, or needs a notice file that Vite does
 *   not collect.
 */
export function formatWebNotices(
  packages: readonly WebPackage[],
  fonts: readonly FontLicence[],
): string {
  const incomplete = packages.filter(isIncomplete);
  if (incomplete.length > 0) {
    const names = incomplete.map(
      (item) => `${item.name} ${item.version} (${item.identifier ?? "no licence"})`,
    );
    throw new WebNoticeError(
      `bundled packages whose licence text or notice file is not in the notices: ${names.join(", ")}`,
    );
  }
  const entries = [...packages.map(packageEntry), ...fonts.map(fontEntry), DATA_ENTRY];
  return `${[INTRODUCTION, ...entries].join("\n\n")}\n`;
}
