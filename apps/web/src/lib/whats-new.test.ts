import { describe, expect, it } from "vitest";
import { getNewestPublishedAt, hasUnreadChangelog } from "./whats-new";

describe("whats-new helpers", () => {
  const entries = [
    { published_at: "2026-11-20T10:00:00Z" },
    { published_at: "2026-12-01T15:30:00Z" },
    { published_at: "2026-11-25T08:00:00Z" },
  ];

  it("finds the newest published_at timestamp", () => {
    expect(getNewestPublishedAt(entries)).toBe("2026-12-01T15:30:00Z");
    expect(getNewestPublishedAt([])).toBeNull();
  });

  it("reports unread when no last-seen date exists or a newer entry was published", () => {
    expect(hasUnreadChangelog([], null)).toBe(false);
    expect(hasUnreadChangelog(entries, null)).toBe(true);
    expect(hasUnreadChangelog(entries, "not-a-date")).toBe(true);
    expect(hasUnreadChangelog(entries, "2026-12-01T15:29:59Z")).toBe(true);
    expect(hasUnreadChangelog(entries, "2026-12-01T15:30:00Z")).toBe(false);
    expect(hasUnreadChangelog(entries, "2026-12-02T00:00:00Z")).toBe(false);
  });
});
