import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { LicenseCheckError } from "../errors.js";
import { parseJsonWithSchema } from "../json-file.js";
import { findBundledPackages } from "./bundled-packages.js";
import { collectFontLicences } from "./font-licences.js";
import { LICENCE_FALLBACKS } from "./licence-fallbacks.js";
import { formatServerNotices } from "./third-party-notices.js";

const FileListSchema = z.array(z.string().min(1)).min(1);

/** Inputs of one run of the notices command. */
export interface NoticesInput {
  /** The command arguments: the output directory, an existing folder. */
  readonly args: readonly string[];
  /** A JSON array with the source files of the server bundle, relative to the repository root. */
  readonly fileList: string;
  /** Absolute path of the repository root. */
  readonly repositoryRoot: string;
  readonly writeError: (line: string) => void;
}

/** Writes the three licence files of the server build. */
function writeLicenceFiles(input: NoticesInput): void {
  const [outDirectory, ...rest] = input.args;
  if (outDirectory === undefined || rest.length > 0) {
    throw new LicenseCheckError("usage: notices <output directory>, with the file list on stdin");
  }
  const files = parseJsonWithSchema("the file list", input.fileList, FileListSchema);
  const packages = findBundledPackages(files, input.repositoryRoot);
  const notices = formatServerNotices(packages, LICENCE_FALLBACKS);
  const fontLicences = collectFontLicences(join(input.repositoryRoot, "devices"));
  writeFileSync(join(outDirectory, "THIRD-PARTY-NOTICES.txt"), notices);
  writeFileSync(join(outDirectory, "OFL.txt"), fontLicences);
  copyFileSync(join(input.repositoryRoot, "LICENSE"), join(outDirectory, "LICENSE"));
}

/**
 * Writes `LICENSE`, `THIRD-PARTY-NOTICES.txt` and `OFL.txt` into the output directory of the server
 * build and returns the process exit code: 0 = written, 2 = a licence text is missing or the input
 * is wrong. Nothing is written when a text is missing.
 */
export function writeNotices(input: NoticesInput): 0 | 2 {
  try {
    writeLicenceFiles(input);
    return 0;
  } catch (error: unknown) {
    // An incomplete notice is reported with a readable message and stops the build; anything else
    // is unexpected and rethrown.
    if (error instanceof LicenseCheckError) {
      input.writeError(`notices: ${error.message}`);
      return 2;
    }
    throw error;
  }
}
