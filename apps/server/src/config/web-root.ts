import { accessSync, constants, opendirSync } from "node:fs";
import { isAbsolute, join } from "node:path";

import { z } from "zod";

/** File name that marks a folder as the built web app. */
export const WEB_ROOT_INDEX_FILE = "index.html";

const NOT_ABSOLUTE_MESSAGE = "must be an absolute path";
const NOT_DIRECTORY_MESSAGE = "must be an existing directory";
const NO_INDEX_MESSAGE = `must contain ${WEB_ROOT_INDEX_FILE}`;

/** Runs a file system probe: `true` when it succeeds, `false` when the path is missing or of the wrong kind. */
function probe(check: () => void): boolean {
  try {
    check();
    return true;
  } catch (error: unknown) {
    // A path that cannot be opened (it is missing, is no directory or is not readable) is a
    // configuration problem, reported to the operator; any other failure is not expected here.
    if (error instanceof Error && "code" in error) {
      return false;
    }
    throw error;
  }
}

function isDirectory(path: string): boolean {
  return probe(() => {
    opendirSync(path).closeSync();
  });
}

function isReadable(path: string): boolean {
  return probe(() => {
    accessSync(path, constants.R_OK);
  });
}

/** The first problem of a `WEB_ROOT` value, or `undefined` when it is usable. */
function describeWebRootProblem(value: string): string | undefined {
  if (!isAbsolute(value)) {
    return NOT_ABSOLUTE_MESSAGE;
  }
  if (!isDirectory(value)) {
    return NOT_DIRECTORY_MESSAGE;
  }
  if (!isReadable(join(value, WEB_ROOT_INDEX_FILE))) {
    return NO_INDEX_MESSAGE;
  }
  return undefined;
}

/**
 * Schema of `WEB_ROOT`: an absolute path to an existing directory that contains
 * `index.html`. The value is kept as given.
 */
export const webRootPath = (): z.ZodPipe<z.ZodString, z.ZodTransform<string, string>> =>
  z.string({ error: NOT_ABSOLUTE_MESSAGE }).transform((value, context): string => {
    const problem = describeWebRootProblem(value);
    if (problem !== undefined) {
      context.issues.push({ code: "custom", message: problem, input: value });
      return z.NEVER;
    }
    return value;
  });
