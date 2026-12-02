import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as trpcPost } from "@/app/api/trpc/[trpc]/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "../context";
import { createCaller } from "../root";

const SITE_URL = "https://cardfeed.example";
const ENTRY_ID = "22222222-2222-4222-8222-222222222222";

const DRAFT_ENTRY = {
  id: ENTRY_ID,
  title: "Audio speed controls",
  body: "You can now replay examples slowly.\nTry it in today's feed.",
  published_at: null,
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

const PUBLISHED_ENTRY = {
  ...DRAFT_ENTRY,
  published_at: "2026-12-01T12:00:00Z",
  updated_at: "2026-12-01T12:00:00Z",
};

function makeAuthedHeaders(): Headers {
  return new Headers({
    origin: SITE_URL,
    cookie: `${SESSION_COOKIE_NAME}=session-token`,
  });
}

describe("tRPC changelog router", () => {
  const originalApiUrl = process.env.API_URL;
  const originalSiteUrl = process.env.SITE_URL;

  beforeEach(() => {
    process.env.API_URL = "http://127.0.0.1:8000";
    process.env.SITE_URL = SITE_URL;
  });

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
    if (originalSiteUrl === undefined) {
      delete process.env.SITE_URL;
    } else {
      process.env.SITE_URL = originalSiteUrl;
    }
    vi.restoreAllMocks();
  });

  it("handles public list and admin CRUD/publish/delete lifecycle", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            entries: [
              {
                id: ENTRY_ID,
                title: PUBLISHED_ENTRY.title,
                body: PUBLISHED_ENTRY.body,
                published_at: PUBLISHED_ENTRY.published_at,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ entries: [DRAFT_ENTRY] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(DRAFT_ENTRY), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...DRAFT_ENTRY, title: "Updated title" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(PUBLISHED_ENTRY), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    const publicList = await caller.changelog.list();
    expect(publicList.entries).toHaveLength(1);

    const adminList = await caller.changelog.adminList();
    expect(adminList.entries[0]?.published_at).toBeNull();

    const created = await caller.changelog.create({
      title: DRAFT_ENTRY.title,
      body: DRAFT_ENTRY.body,
    });
    expect(created.id).toBe(ENTRY_ID);

    const updated = await caller.changelog.update({
      entry_id: ENTRY_ID,
      title: "Updated title",
    });
    expect(updated.title).toBe("Updated title");

    const published = await caller.changelog.publish({ entry_id: ENTRY_ID });
    expect(published.published_at).toBe("2026-12-01T12:00:00Z");

    const removed = await caller.changelog.remove({ entry_id: ENTRY_ID });
    expect(removed).toEqual({ deleted: true });

    expect(fetchSpy.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/changelog");
    expect(fetchSpy.mock.calls[1]?.[0]).toBe(
      "http://127.0.0.1:8000/admin/changelog",
    );
    expect(fetchSpy.mock.calls[2]?.[1]?.method).toBe("POST");
    expect(fetchSpy.mock.calls[3]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/changelog/${ENTRY_ID}`,
    );
    expect(fetchSpy.mock.calls[3]?.[1]?.method).toBe("PATCH");
    expect(fetchSpy.mock.calls[4]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/changelog/${ENTRY_ID}/publish`,
    );
    expect(fetchSpy.mock.calls[5]?.[0]).toBe(
      `http://127.0.0.1:8000/admin/changelog/${ENTRY_ID}`,
    );
    expect(fetchSpy.mock.calls[5]?.[1]?.method).toBe("DELETE");
  });

  it("enforces CSRF on changelog mutations and maps 404 NOT_FOUND", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const missingOriginRes = await trpcPost(
      new Request(`${SITE_URL}/api/trpc/changelog.create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `${SESSION_COOKIE_NAME}=session-token`,
        },
        body: JSON.stringify({ title: "Hi", body: "Hello" }),
      }),
    );
    expect(missingOriginRes.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "NOT_FOUND",
            type: "not_found",
            message: "Entry missing",
            request_id: "req-404",
          },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } },
      ),
    );

    const ctx = await createTRPCContext({ headers: makeAuthedHeaders() });
    const caller = createCaller(ctx);

    await expect(
      caller.changelog.publish({ entry_id: ENTRY_ID }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "NOT_FOUND",
    });
  });
});
