import { expect, test, type BrowserContext, type Response } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

const CARD_NEW_1 = "11111111-1111-4111-8111-111111111111";
const CARD_NEW_2 = "22222222-2222-4222-8222-222222222222";
const CARD_REV_1 = "33333333-3333-4333-8333-333333333333";
const CARD_REV_2 = "44444444-4444-4444-8444-444444444444";

const SAMPLE_TODAY_QUEUE = {
  date: "2026-12-01",
  level: "A1",
  new_limit: 5,
  released_today: 2,
  new: [
    {
      card_id: CARD_NEW_1,
      level: "A1",
      front: "Could I get a coffee to go, please?",
      back: "Posso pedir um café para viagem, por favor?",
      example: "I usually get a coffee to go before work.",
    },
    {
      card_id: CARD_NEW_2,
      level: "A1",
      front: "Where is the nearest subway station?",
      back: "Onde fica a estação de metrô mais próxima?",
      example: "Excuse me, where is the nearest subway station?",
    },
  ],
  reviews: [
    {
      card_id: CARD_REV_1,
      level: "A1",
      front: "Good morning",
      back: "Bom dia",
      example: "Good morning, everyone!",
    },
    {
      card_id: CARD_REV_2,
      level: "A1",
      front: "Thank you very much",
      back: "Muito obrigado",
      example: "Thank you very much for your help.",
    },
  ],
  reviews_total: 2,
};

const EMPTY_TODAY_QUEUE = {
  date: "2026-12-01",
  level: "A1",
  new_limit: 5,
  released_today: 5,
  new: [],
  reviews: [],
  reviews_total: 0,
};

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

async function setSessionCookie(context: BrowserContext) {
  await context.addCookies([
    {
      name: "cardfeed_session",
      value: "e2e-study-session",
      url: "http://127.0.0.1:3100",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

function trpcBatchSuccess(data: unknown) {
  return JSON.stringify([{ result: { data } }]);
}

function trpcBatchError(
  message: string,
  code: string,
  httpStatus: number,
  path: string,
) {
  return JSON.stringify([
    {
      error: {
        message,
        code: -32000,
        data: { code, httpStatus, path },
      },
    },
  ]);
}

test.describe("daily feed and story review flows", () => {
  test("redirects unauthenticated visitors from /feed and /review to /login with internal next", async ({
    page,
  }) => {
    await page.goto("/feed");
    await expect(page).toHaveURL(/\/login\?next=%2Ffeed$/);

    await page.goto("/review");
    await expect(page).toHaveURL(/\/login\?next=%2Freview$/);
  });

  for (const viewport of VIEWPORTS) {
    test(`daily feed and story review end-to-end flow (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      let todayCallCount = 0;
      const reviewPayloads: unknown[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        if (url.includes("srs.today")) {
          todayCallCount += 1;
          const payload =
            reviewPayloads.length >= 2 ? EMPTY_TODAY_QUEUE : SAMPLE_TODAY_QUEUE;
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess(payload),
          });
          return;
        }

        if (url.includes("srs.review")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            { card_id: string; grade: string }
          >;
          const item = parsedBody["0"];
          reviewPayloads.push(item);

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              card_id: item?.card_id ?? CARD_REV_1,
              due_at: "2026-12-02T03:00:00Z",
            }),
          });
          return;
        }

        await route.continue();
      });

      const feedResponse = await page.goto("/feed");
      expect(feedResponse?.status()).toBe(200);
      assertSecurityHeaders(feedResponse);

      await expect(page.getByTestId("daily-new-count")).toHaveText("2/5");
      await expect(page.getByTestId("daily-reviews-count")).toHaveText("2");

      const firstPost = page.getByTestId("card-post").first();
      await expect(firstPost).toContainText(
        "Could I get a coffee to go, please?",
      );
      await expect(firstPost).not.toContainText(
        "Posso pedir um café para viagem, por favor?",
      );
      // Cards have no audio yet, so the play button must stay hidden.
      await expect(
        firstPost.getByRole("button", { name: /Reproduzir áudio/i }),
      ).toHaveCount(0);

      await firstPost
        .getByRole("button", { name: "Mostrar tradução" })
        .click();
      await expect(firstPost).toContainText(
        "Posso pedir um café para viagem, por favor?",
      );
      await expect(firstPost).toContainText(
        "I usually get a coffee to go before work.",
      );

      const feedHasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(feedHasOverflow).toBe(false);

      // Navigate to story review from DailyProgressHeader
      await page.getByTestId("daily-reviews-link").click();
      await expect(page).toHaveURL(/\/review$/);

      await expect(page.getByTestId("story-card-front")).toHaveText(
        "Good morning",
      );
      await expect(page.getByTestId("story-progress-counter")).toHaveText(
        "1 / 2",
      );
      await expect(page.getByTestId("story-card-revealed")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: /Reproduzir áudio/i }),
      ).toHaveCount(0);

      // Tap to reveal back and example
      await page.getByTestId("story-reveal-button").click();
      await expect(page.getByTestId("story-card-revealed")).toContainText(
        "Bom dia",
      );
      await expect(page.getByTestId("story-card-revealed")).toContainText(
        "Good morning, everyone!",
      );

      const reviewHasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(reviewHasOverflow).toBe(false);

      // ArrowRight => good
      await page.keyboard.press("ArrowRight");
      await expect(page.getByTestId("story-card-front")).toHaveText(
        "Thank you very much",
      );
      await expect(page.getByTestId("story-progress-counter")).toHaveText(
        "2 / 2",
      );

      // ArrowLeft => again on last card triggers queue refetch and shows empty state
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByTestId("story-review-empty")).toBeVisible();
      await expect(page.getByTestId("story-review-empty")).toContainText(
        "Volte amanhã",
      );

      expect(todayCallCount).toBeGreaterThanOrEqual(2);
      expect(reviewPayloads).toEqual([
        { card_id: CARD_REV_1, grade: "good" },
        { card_id: CARD_REV_2, grade: "again" },
      ]);
    });
  }

  test("handles 409 CARD_NOT_DUE and 404 quietly without crashing", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let reviewCalls = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      if (url.includes("srs.today")) {
        const payload =
          reviewCalls >= 2 ? EMPTY_TODAY_QUEUE : SAMPLE_TODAY_QUEUE;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess(payload),
        });
        return;
      }

      if (url.includes("srs.review")) {
        reviewCalls += 1;
        if (reviewCalls === 1) {
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: trpcBatchError(
              "CARD_NOT_DUE",
              "CONFLICT",
              409,
              "srs.review",
            ),
          });
          return;
        }
        await route.fulfill({
          status: 404,
          contentType: "application/json",
          body: trpcBatchError("NOT_FOUND", "NOT_FOUND", 404, "srs.review"),
        });
        return;
      }

      await route.continue();
    });

    const response = await page.goto("/review");
    expect(response?.status()).toBe(200);
    assertSecurityHeaders(response);

    await expect(page.getByTestId("story-card-front")).toHaveText(
      "Good morning",
    );
    await page.getByTestId("story-grade-good").click();

    await expect(page.getByTestId("story-feedback")).toContainText(
      "Este card ainda não está vencido para revisão.",
    );
    await expect(page.getByTestId("story-card-front")).toHaveText(
      "Thank you very much",
    );

    await page.getByTestId("story-grade-again").click();
    await expect(page.getByTestId("story-review-empty")).toBeVisible();
    await expect(page.getByTestId("story-feedback")).toContainText(
      "Este card não está disponível na sua fila de estudo.",
    );
  });

  test("renders error state and allows retry on /feed when API is unavailable", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let attempts = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      if (url.includes("srs.today")) {
        attempts += 1;
        if (attempts === 1) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: trpcBatchError(
              "TEMPORARILY_UNAVAILABLE",
              "SERVICE_UNAVAILABLE",
              503,
              "srs.today",
            ),
          });
          return;
        }

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess(EMPTY_TODAY_QUEUE),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/feed");
    await expect(page.getByTestId("feed-error")).toBeVisible();
    await page
      .getByTestId("feed-error")
      .getByRole("button", { name: "Tentar novamente" })
      .click();
    await expect(page.getByTestId("feed-empty")).toBeVisible();
  });
});
