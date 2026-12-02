import { describe, expect, it } from "vitest";
import {
  AdminChangelogEntrySchema,
  ChangelogEntryIdInSchema,
  CreateChangelogInSchema,
  PublicChangelogListOutSchema,
  UpdateChangelogInSchema,
} from "./changelog";

const ENTRY_ID = "22222222-2222-4222-8222-222222222222";

describe("changelog schemas", () => {
  it("enforces title (1..120) and body (1..2000) lengths and strict objects", () => {
    expect(
      CreateChangelogInSchema.safeParse({
        title: "New review streaks",
        body: "Line 1\nLine 2",
      }).success,
    ).toBe(true);

    expect(
      CreateChangelogInSchema.safeParse({ title: "   ", body: "Text" }).success,
    ).toBe(false);
    expect(
      CreateChangelogInSchema.safeParse({
        title: "t".repeat(121),
        body: "Text",
      }).success,
    ).toBe(false);
    expect(
      CreateChangelogInSchema.safeParse({
        title: "Title",
        body: "b".repeat(2001),
      }).success,
    ).toBe(false);
    expect(
      CreateChangelogInSchema.safeParse({
        title: "Title",
        body: "Body",
        published_at: "2026-12-01T00:00:00Z",
      }).success,
    ).toBe(false);

    expect(
      UpdateChangelogInSchema.safeParse({ entry_id: ENTRY_ID }).success,
    ).toBe(false);
    expect(
      UpdateChangelogInSchema.safeParse({
        entry_id: "not-a-uuid",
        title: "Updated",
      }).success,
    ).toBe(false);
    expect(
      UpdateChangelogInSchema.safeParse({
        entry_id: ENTRY_ID,
        title: "Updated title",
      }).success,
    ).toBe(true);
    expect(
      ChangelogEntryIdInSchema.safeParse({ entry_id: "bad" }).success,
    ).toBe(false);
  });

  it("strips extra fields from admin and public changelog entries", () => {
    const adminEntry = AdminChangelogEntrySchema.parse({
      id: ENTRY_ID,
      title: "Draft note",
      body: "Plain text body",
      published_at: null,
      created_at: "2026-12-01T10:00:00Z",
      updated_at: "2026-12-01T10:05:00Z",
      author_id: "strip-me",
    });
    expect("author_id" in adminEntry).toBe(false);

    const publicList = PublicChangelogListOutSchema.parse({
      entries: [
        {
          id: ENTRY_ID,
          title: "Release 1",
          body: "Plain text",
          published_at: "2026-12-01T12:00:00Z",
          internal_flag: true,
        },
      ],
    });
    expect("internal_flag" in publicList.entries[0]!).toBe(false);
  });
});
