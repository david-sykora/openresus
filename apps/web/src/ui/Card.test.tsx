import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { Button } from "./Button.js";
import { Card } from "./Card.js";
import CARD from "./Card.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("Card", () => {
  it("shows a bold title and the actions in a head row", () => {
    render(() => (
      <Card variant="raised" title="Devices" actions={<Button variant="quiet" label="Edit" />}>
        <Button variant="secondary" label="Body" />
      </Card>
    ));
    expect(screen.getByRole("heading", { name: "Devices" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Body" })).toBeTruthy();
  });

  it("has no head row without a title and actions", () => {
    const { container } = render(() => (
      <Card variant="flat">
        <Button variant="secondary" label="Body" />
      </Card>
    ));
    expect(container.querySelector("h3")).toBeNull();
    expect(screen.getByRole("button", { name: "Body" })).toBeTruthy();
  });

  it("shows the actions without a title", () => {
    render(() => <Card variant="flat" actions={<Button variant="quiet" label="More" />} />);
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("keeps a hidden title as the accessible name of the card without drawing it", () => {
    const { container } = render(() => (
      <Card variant="raised" title="Current rhythm" titleHidden>
        <Button variant="secondary" label="Body" />
      </Card>
    ));
    expect(screen.getByRole("region", { name: "Current rhythm" })).toBeTruthy();
    expect(container.querySelector("h3")?.className).toContain("hidden");
    expect(container.querySelector("[class*='head']")).toBeNull();
    expect(declarationsOf(CARD, ".hidden").get("clip-path")).toBe("inset(50%)");
  });

  it("shows the actions of a card with a hidden title in a head row", () => {
    render(() => (
      <Card
        variant="flat"
        title="Hidden"
        titleHidden
        actions={<Button variant="quiet" label="More" />}
      />
    ));
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Hidden" })).toBeTruthy();
  });

  it("gives the raised variant a shadow and the flat variant none", () => {
    const { container, unmount } = render(() => <Card variant="raised" />);
    expect(container.querySelector("section")?.className).toContain("raised");
    expect(container.querySelector("section")?.getAttribute("data-variant")).toBe("raised");
    unmount();
    const flat = render(() => <Card variant="flat" />);
    expect(flat.container.querySelector("section")?.className).not.toContain("raised");
  });
});

describe("Card look", () => {
  it("has a bold title at the body size, a shadow only when raised, a hairline and --radius-card", () => {
    const title = declarationsOf(CARD, ".title");
    expect(title.get("font-weight")).toBe("700");
    expect(title.get("font-size")).toBe("var(--font-size-body)");
    expect(declarationsOf(CARD, ".raised").get("box-shadow")).toBe("var(--shadow-card)");
    const card = declarationsOf(CARD, ".card");
    expect(card.has("box-shadow")).toBe(false);
    expect(card.get("background-color")).toBe("var(--color-surface)");
    expect(card.get("border")).toBe("var(--border-width) solid var(--color-line)");
    expect(card.get("border-radius")).toBe("var(--radius-card)");
  });
});
