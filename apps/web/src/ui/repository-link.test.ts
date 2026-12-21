import { describe, expect, it } from "vitest";

import { SOCIAL_LINKS, githubUrl, scenarioGuideLinks, socialUrl } from "./repository-link.js";

import type { SocialLink } from "./repository-link.js";

describe("repository address", () => {
  it("LL-45 LL-14 commits the constant with the repository, Instagram and Facebook links", () => {
    expect(SOCIAL_LINKS).toEqual([
      { id: "github", url: "https://github.com/david-sykora/openresus" },
      { id: "instagram", url: "https://www.instagram.com/openresus.training/" },
      { id: "facebook", url: "https://www.facebook.com/profile.php?id=61586988248593" },
    ]);
    expect(githubUrl(SOCIAL_LINKS)).toBe("https://github.com/david-sykora/openresus");
    expect(socialUrl(SOCIAL_LINKS, "instagram")).toBe(
      "https://www.instagram.com/openresus.training/",
    );
    expect(socialUrl(SOCIAL_LINKS, "facebook")).toBe(
      "https://www.facebook.com/profile.php?id=61586988248593",
    );
  });

  it("LL-45 LL-40 the module exports the committed constant: each link once, with an absolute https address", () => {
    expect(SOCIAL_LINKS.map((link) => link.id)).toEqual(["github", "instagram", "facebook"]);
    expect(SOCIAL_LINKS.at(0)?.url).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+$/u);
    for (const link of SOCIAL_LINKS) {
      expect(link.url).toMatch(/^https:\/\//u);
    }
  });

  it("LL-45 LL-14 finds the repository by its id, whatever the order, and is empty without one", () => {
    const reversed: readonly SocialLink[] = [
      { id: "facebook", url: "https://example.org/fb" },
      { id: "instagram", url: "https://example.org/ig" },
      { id: "github", url: "https://example.org/code" },
    ];
    expect(githubUrl(reversed)).toBe("https://example.org/code");
    expect(socialUrl(reversed, "instagram")).toBe("https://example.org/ig");
    expect(socialUrl(reversed, "facebook")).toBe("https://example.org/fb");
    expect(githubUrl([])).toBe("");
    expect(githubUrl([{ id: "instagram", url: "https://example.org/ig" }])).toBe("");
  });

  it("LL-45 LL-49 an address that is not set is an empty string", () => {
    const unset: readonly SocialLink[] = [{ id: "github", url: "" }];
    expect(githubUrl(unset)).toBe("");
    expect(socialUrl(unset, "facebook")).toBe("");
  });
});

describe("addresses of the scenario guide", () => {
  it("SI-72 builds the format page, its prompt section and the scenario folder from the repository address", () => {
    expect(scenarioGuideLinks(SOCIAL_LINKS)).toEqual({
      format: "https://github.com/david-sykora/openresus/blob/main/docs/scenarios/format.md",
      prompt:
        "https://github.com/david-sykora/openresus/blob/main/docs/scenarios/format.md#generate-a-scenario-with-a-language-model",
      patterns: "https://github.com/david-sykora/openresus/tree/main/scenarios",
    });
  });

  it("SI-72 follows the repository address and ignores a slash at its end", () => {
    const links: readonly SocialLink[] = [{ id: "github", url: "https://example.org/code/" }];

    expect(scenarioGuideLinks(links)?.patterns).toBe(
      "https://example.org/code/tree/main/scenarios",
    );
  });

  it("SI-72 gives no address when the repository address is empty or missing", () => {
    expect(scenarioGuideLinks([{ id: "github", url: "" }])).toBeUndefined();
    expect(scenarioGuideLinks([])).toBeUndefined();
  });
});
