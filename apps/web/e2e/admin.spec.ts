import http from "node:http";
import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Response,
} from "@playwright/test";

const MOCK_API_PORT = 3101;
const LEARNER_ID = "11111111-1111-4111-8111-111111111111";
const ENTRY_ID = "22222222-2222-4222-8222-222222222222";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

function assertSecurityHeaders(response: Response | null) {
  expect(response).not.toBeNull();
  const headers = response!.headers();

  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-powered-by"]).toBeUndefined();

  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("'strict-dynamic'");
  expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
}

async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function setSessionCookie(context: BrowserContext, value: string) {
  await context.addCookies([
    {
      name: "cardfeed_session",
      value,
      url: "http://127.0.0.1:3100",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

function getTrpcProcedures(url: string): string[] {
  const pathname = new URL(url).pathname;
  const prefix = "/api/trpc/";
  const idx = pathname.indexOf(prefix);
  if (idx === -1) return [];
  return pathname.slice(idx + prefix.length).split(",").filter(Boolean);
}

function getTrpcBatchInputs(url: string): Record<string, unknown> {
  const raw = new URL(url).searchParams.get("input");
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function trpcResponse(url: string, items: unknown[]) {
  const isBatch = new URL(url).searchParams.get("batch") === "1";
  if (isBatch) {
    return JSON.stringify(items.map((data) => ({ result: { data } })));
  }
  return JSON.stringify({ result: { data: items[0] } });
}

let mockApiServer: http.Server | null = null;

test.describe.configure({ mode: "serial" });

test.describe("admin console and learner what's new", () => {
  test.beforeAll(async () => {
    mockApiServer = http.createServer((req, res) => {
      if (req.url === "/auth/me" && req.method === "GET") {
        const auth = req.headers.authorization ?? "";
        if (auth === "Bearer e2e-admin-session") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              email: "admin@example.com",
              email_verified: true,
              role: "admin",
              plan: "vip",
              time_zone: "UTC",
              has_password: true,
            }),
          );
          return;
        }
        if (auth === "Bearer e2e-user-session") {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              email: "learner@example.com",
              email_verified: true,
              role: "user",
              plan: "free",
              time_zone: "UTC",
              has_password: true,
            }),
          );
          return;
        }
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: {
              code: "UNAUTHORIZED",
              type: "authentication",
              message: "Sign in to continue",
              request_id: "req-401",
            },
          }),
        );
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: {
            code: "NOT_FOUND",
            type: "not_found",
            message: "Not found",
            request_id: "req-404",
          },
        }),
      );
    });

    await new Promise<void>((resolve) => {
      mockApiServer!.listen(MOCK_API_PORT, "127.0.0.1", () => resolve());
    });
  });

  test.afterAll(async () => {
    if (!mockApiServer) return;
    await new Promise<void>((resolve) => {
      mockApiServer!.close(() => resolve());
    });
    mockApiServer = null;
  });

  test("returns 404 on /admin and /admin/content for anonymous and non-admin users", async ({
    context,
    page,
  }) => {
    const anonResponse = await page.goto("/admin");
    expect(anonResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "Página não encontrada" }),
    ).toBeVisible();

    await setSessionCookie(context, "e2e-user-session");
    const nonAdminConsole = await page.goto("/admin");
    expect(nonAdminConsole?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: "Página não encontrada" }),
    ).toBeVisible();

    const nonAdminContent = await page.goto("/admin/content");
    expect(nonAdminContent?.status()).toBe(404);
  });

  for (const viewport of VIEWPORTS) {
    test(`admin finds a user and grants a VIP courtesy (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context, "e2e-admin-session");

      let learnerRecord = {
        id: LEARNER_ID,
        email: "learner@example.com",
        role: "user",
        email_verified: true,
        created_at: "2026-10-01T10:00:00Z",
        plan: "free",
        status: "active",
        current_period_end: null as string | null,
        levels: [{ language: "en-US", level: "A2" }],
      };

      const grantedPayloads: unknown[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (route.request().method() === "POST") {
          const body = route.request().postDataJSON() as Record<
            string,
            unknown
          >;
          const results = procedures.map((proc, index) => {
            const input = body[String(index)];
            if (proc === "admin.grantCourtesy") {
              grantedPayloads.push(input);
              learnerRecord = {
                ...learnerRecord,
                plan: "vip",
                current_period_end: "2027-01-01T00:00:00Z",
              };
              return learnerRecord;
            }
            return {};
          });
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcResponse(url, results),
          });
          return;
        }

        const inputs = getTrpcBatchInputs(url);
        const results = procedures.map((proc, index) => {
          const input = inputs[String(index)] as
            | { q?: string; user_id?: string }
            | undefined;
          if (proc === "admin.users") {
            const q = input?.q?.toLowerCase() ?? "";
            const users =
              !q || learnerRecord.email.toLowerCase().includes(q)
                ? [learnerRecord]
                : [];
            return { users };
          }
          if (proc === "admin.userDetail") {
            return learnerRecord;
          }
          if (proc === "admin.userAiUsage") {
            return {
              days: 30,
              by_feature: [
                {
                  feature: "tutor",
                  calls: 4,
                  input_tokens: 1200,
                  output_tokens: 400,
                  cost_usd: null,
                },
              ],
              by_day: [{ day: "2026-12-01", calls: 4, cost_usd: null }],
            };
          }
          if (proc === "admin.actions") {
            return { actions: [] };
          }
          return {};
        });

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcResponse(url, results),
        });
      });

      const response = await page.goto("/admin");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);
      await assertNoHorizontalOverflow(page);

      const searchInput = page.getByTestId("admin-user-search-input");
      const searchFontSize = await searchInput.evaluate(
        (el) => getComputedStyle(el).fontSize,
      );
      expect(searchFontSize).toBe("16px");

      await searchInput.fill("learner");
      await page.getByTestId("admin-user-search-submit").click();

      const userRow = page.getByTestId(`admin-user-row-${LEARNER_ID}`);
      await expect(userRow).toContainText("learner@example.com");
      await userRow.click();

      const detail = page.getByTestId("admin-user-detail");
      await expect(detail).toContainText("learner@example.com");
      await expect(detail).toContainText("—");

      const grantButton = page.getByTestId("grant-courtesy-button");
      const grantBox = await grantButton.boundingBox();
      expect(grantBox?.height ?? 0).toBeGreaterThanOrEqual(48);

      await page.getByTestId("courtesy-days-input").fill("30");
      await page
        .getByTestId("courtesy-reason-input")
        .fill("Beta tester reward");
      await grantButton.click();

      await expect(detail).toContainText("VIP");
      await expect(page.getByTestId("admin-user-period-end")).not.toHaveText(
        "—",
      );
      expect(grantedPayloads).toEqual([
        {
          user_id: LEARNER_ID,
          days: 30,
          reason: "Beta tester reward",
        },
      ]);
      await assertNoHorizontalOverflow(page);
    });

    test(`admin publishes a changelog entry and a learner sees the what's new dot (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context, "e2e-admin-session");

      type StoredEntry = {
        id: string;
        title: string;
        body: string;
        published_at: string | null;
        created_at: string;
        updated_at: string;
      };

      const entries: StoredEntry[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (route.request().method() === "POST") {
          const body = route.request().postDataJSON() as Record<
            string,
            unknown
          >;
          const results = procedures.map((proc, index) => {
            const input = body[String(index)] as
              | { title?: string; body?: string; entry_id?: string }
              | undefined;
            if (proc === "changelog.create") {
              const created: StoredEntry = {
                id: ENTRY_ID,
                title: input?.title ?? "",
                body: input?.body ?? "",
                published_at: null,
                created_at: "2026-12-01T10:00:00Z",
                updated_at: "2026-12-01T10:00:00Z",
              };
              entries.unshift(created);
              return created;
            }
            if (proc === "changelog.publish") {
              const target = entries.find((e) => e.id === input?.entry_id);
              if (target) {
                target.published_at = "2026-12-01T15:00:00Z";
                target.updated_at = "2026-12-01T15:00:00Z";
                return target;
              }
            }
            return {};
          });
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcResponse(url, results),
          });
          return;
        }

        const results = procedures.map((proc) => {
          if (proc === "admin.users") {
            return { users: [] };
          }
          if (proc === "admin.actions") {
            return { actions: [] };
          }
          if (proc === "changelog.adminList") {
            return { entries };
          }
          if (proc === "changelog.list") {
            return {
              entries: entries
                .filter((e) => e.published_at !== null)
                .map((e) => ({
                  id: e.id,
                  title: e.title,
                  body: e.body,
                  published_at: e.published_at,
                })),
            };
          }
          if (proc === "srs.today") {
            return {
              date: "2026-12-01",
              level: "A1",
              new_limit: 5,
              released_today: 0,
              new: [],
              reviews: [],
              reviews_total: 0,
            };
          }
          if (proc === "feed.usage") {
            return {
              chat: { used: 0, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
              words: { used: 0, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
            };
          }
          if (proc === "quota.audio") {
            return {
              period: "day",
              used: 0,
              limit: 10,
              resets_at: "2026-12-02T03:00:00Z",
              promo_credits: 0,
              promo_expires_at: null,
            };
          }
          return {};
        });

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcResponse(url, results),
        });
      });

      await page.goto("/admin");
      await page.getByTestId("admin-console-tab-changelog").click();
      await page.getByTestId("changelog-new-draft-button").click();

      await page
        .getByTestId("changelog-title-input")
        .fill("Novas revisões por stories");
      await page
        .getByTestId("changelog-body-input")
        .fill("Linha 1 com texto simples.\n<b>sem html</b>");
      await page.getByTestId("changelog-save-button").click();

      const entryCard = page.getByTestId(`admin-changelog-entry-${ENTRY_ID}`);
      await expect(entryCard).toContainText("Novas revisões por stories");
      await expect(entryCard).toContainText("Rascunho");

      await page.getByTestId(`changelog-publish-${ENTRY_ID}`).click();
      await expect(entryCard).toContainText("Publicado");

      // Switch to learner session and visit /feed
      await setSessionCookie(context, "e2e-user-session");
      await page.goto("/feed");
      await page.evaluate(() => window.localStorage.clear());
      await page.reload();

      await assertNoHorizontalOverflow(page);
      await expect(page.getByTestId("whats-new-dot")).toBeVisible();

      await page.getByTestId("whats-new-button").click();
      const dialog = page.getByTestId("whats-new-dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("Novas revisões por stories");
      await expect(dialog).toContainText("<b>sem html</b>");

      // Closing with Escape confirms keyboard usability; dot is cleared and only last-seen date is stored.
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(page.getByTestId("whats-new-dot")).toBeHidden();

      const storageKeys = await page.evaluate(() =>
        Object.keys(window.localStorage),
      );
      expect(storageKeys).toEqual(["cardfeed_changelog_seen_at"]);
    });

    test(`admin grants promo audio credits and sees promo_granted in action log and speech in AI usage (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context, "e2e-admin-session");

      const learnerRecord = {
        id: LEARNER_ID,
        email: "learner@example.com",
        role: "user",
        email_verified: true,
        created_at: "2026-10-01T10:00:00Z",
        plan: "free",
        status: "active",
        current_period_end: null as string | null,
        levels: [{ language: "en-US", level: "A2" }],
      };

      const promoPayloads: unknown[] = [];
      const actionLog: Array<{
        id: string;
        created_at: string;
        admin_email: string;
        action: string;
        target_email: string | null;
        reason: string | null;
        until: string | null;
      }> = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (route.request().method() === "POST") {
          const body = route.request().postDataJSON() as Record<
            string,
            unknown
          >;
          const results = procedures.map((proc, index) => {
            const input = body[String(index)] as
              | {
                  user_id?: string;
                  credits?: number;
                  days?: number;
                  reason?: string;
                }
              | undefined;
            if (proc === "admin.grantPromo") {
              promoPayloads.push(input);
              actionLog.unshift({
                id: "33333333-3333-4333-8333-333333333333",
                created_at: "2026-12-01T16:00:00Z",
                admin_email: "admin@example.com",
                action: "promo_granted",
                target_email: learnerRecord.email,
                reason: input?.reason ?? null,
                until: "2026-12-31T16:00:00Z",
              });
              return { granted: true };
            }
            return {};
          });
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcResponse(url, results),
          });
          return;
        }

        const results = procedures.map((proc) => {
          if (proc === "admin.users") {
            return { users: [learnerRecord] };
          }
          if (proc === "admin.userDetail") {
            return learnerRecord;
          }
          if (proc === "admin.userAiUsage") {
            return {
              days: 30,
              by_feature: [
                {
                  feature: "tutor",
                  calls: 4,
                  input_tokens: 1200,
                  output_tokens: 400,
                  cost_usd: 0.01,
                },
                {
                  feature: "speech",
                  calls: 2,
                  input_tokens: 600,
                  output_tokens: 180,
                  cost_usd: 0.004,
                },
              ],
              by_day: [{ day: "2026-12-01", calls: 6, cost_usd: 0.014 }],
            };
          }
          if (proc === "admin.actions") {
            return { actions: actionLog };
          }
          return {};
        });

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcResponse(url, results),
        });
      });

      const response = await page.goto("/admin");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);
      await assertNoHorizontalOverflow(page);

      await page.getByTestId(`admin-user-row-${LEARNER_ID}`).click();
      const detail = page.getByTestId("admin-user-detail");
      await expect(detail).toContainText("Resumo para voz");

      const promoButton = page.getByTestId("grant-promo-button");
      const promoBox = await promoButton.boundingBox();
      expect(promoBox?.height ?? 0).toBeGreaterThanOrEqual(48);

      await page.getByTestId("promo-credits-input").fill("15");
      await page.getByTestId("promo-days-input").fill("30");
      await page
        .getByTestId("promo-reason-input")
        .fill("Campanha de boas-vindas");
      await promoButton.click();

      await expect(page.getByTestId("toast")).toContainText(
        "Créditos promocionais concedidos.",
      );
      expect(promoPayloads).toEqual([
        {
          user_id: LEARNER_ID,
          credits: 15,
          days: 30,
          reason: "Campanha de boas-vindas",
        },
      ]);

      await page.getByTestId("admin-console-tab-actions").click();
      const actionsList = page.getByTestId("admin-actions-list");
      await expect(actionsList).toContainText("Créditos de áudio concedidos");
      await expect(actionsList).toContainText("Créditos válidos até");
      await expect(actionsList).toContainText("Campanha de boas-vindas");
      await assertNoHorizontalOverflow(page);
    });
  }
});
