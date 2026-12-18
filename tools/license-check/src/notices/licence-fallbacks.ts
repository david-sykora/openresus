/** A licence text for a package that is published without a licence file. */
export interface LicenceFallback {
  /** Package name. */
  readonly name: string;
  /** The exact version the text was checked for; another version needs a new check. */
  readonly version: string;
  /** The `license` field of that version. */
  readonly licence: string;
  /** Where the licence and the copyright holder are stated. */
  readonly reason: string;
  /** The licence text with the copyright line. */
  readonly text: string;
}

/** The MIT licence text with the copyright line of one holder. */
function mitText(copyright: string): string {
  return `MIT License

${copyright}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
}

/**
 * The approved fallbacks. An entry is added in review only, for a package that states its licence
 * but ships no licence file. An entry that no bundled package uses stops the build, so a stale one
 * cannot stay.
 */
export const LICENCE_FALLBACKS: readonly LicenceFallback[] = [
  {
    name: "abstract-logging",
    version: "2.0.1",
    licence: "MIT",
    reason:
      "The package has no licence file. Its package.json states MIT and the author; its readme links to the MIT licence.",
    text: mitText("Copyright (c) James Sumners"),
  },
];
