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
      source: "official",
      level: "A1",
      front: "actually",
      back: "na verdade",
      example: "Actually, I moved here last year.",
      example_back: "Na verdade, eu me mudei para cá no ano passado.",
      usage_note:
        "Falso cognato: significa na verdade, não atualmente (currently).",
    },
    {
      card_id: CARD_NEW_2,
      source: "official",
      level: "A1",
      front: "commute",
      back: "trajeto diário",
      example: "She takes the train to work every morning.",
      example_back: "Ela pega o trem para o trabalho todas as manhãs.",
      usage_note: null,
    },
  ],
  reviews: [
    {
      card_id: CARD_REV_1,
      source: "official",
      level: "A1",
      front: "morning",
      back: "manhã",
      example: "Good morning, everyone!",
      example_back: "Bom dia, pessoal!",
      usage_note: "Cumprimento usado antes do meio-dia.",
    },
    {
      card_id: CARD_REV_2,
      source: "official",
      level: "A1",
      front: "help",
      back: "ajuda",
      example: "Thank you very much for your help.",
      example_back: "Muito obrigado pela sua ajuda.",
      usage_note: null,
    },
  ],
  reviews_total: 2,
  next_review_at: null,
};

const SAMPLE_USAGE = {
  chat: { used: 2, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
  words: { used: 0, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
};

const SAMPLE_AUDIO_QUOTA = {
  period: "day",
  used: 1,
  limit: 10,
  resets_at: "2026-12-02T03:00:00Z",
  promo_credits: 0,
  promo_expires_at: null,
};

function getTrpcProcedures(url: string): string[] {
  const pathname = new URL(url).pathname;
  const prefix = "/api/trpc/";
  const idx = pathname.indexOf(prefix);
  if (idx === -1) return [];
  return pathname.slice(idx + prefix.length).split(",").filter(Boolean);
}

const EMPTY_TODAY_QUEUE = {
  date: "2026-12-01",
  level: "A1",
  new_limit: 5,
  released_today: 5,
  new: [],
  reviews: [],
  reviews_total: 0,
  next_review_at: null,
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
    test(`daily feed, report flow and story review end-to-end (${viewport.name})`, async ({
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
      const reportPayloads: unknown[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (
          procedures.length > 0 &&
          procedures.every(
            (p) => p === "srs.today" || p === "feed.usage" || p === "quota.audio",
          )
        ) {
          const items = procedures.map((proc) => {
            if (proc === "srs.today") {
              todayCallCount += 1;
              const payload =
                reviewPayloads.length >= 2
                  ? {
                      ...EMPTY_TODAY_QUEUE,
                      next_review_at: new Date(
                        Date.now() + 8 * 60 * 1000,
                      ).toISOString(),
                    }
                  : SAMPLE_TODAY_QUEUE;
              return { result: { data: payload } };
            }
            if (proc === "quota.audio") {
              return { result: { data: SAMPLE_AUDIO_QUOTA } };
            }
            return { result: { data: SAMPLE_USAGE } };
          });
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(items),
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

          const dueOffsetMs =
            item?.grade === "again"
              ? 10 * 60 * 1000
              : 3 * 24 * 60 * 60 * 1000;

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              card_id: item?.card_id ?? CARD_REV_1,
              due_at: new Date(Date.now() + dueOffsetMs).toISOString(),
            }),
          });
          return;
        }

        if (url.includes("curriculum.report")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            { card_id: string }
          >;
          const item = parsedBody["0"];
          reportPayloads.push(item);

          if (item?.card_id === CARD_NEW_2) {
            await route.fulfill({
              status: 429,
              contentType: "application/json",
              body: trpcBatchError(
                "TOO_MANY_REQUESTS",
                "TOO_MANY_REQUESTS",
                429,
                "curriculum.report",
              ),
            });
            return;
          }

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({ reported: true }),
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

      // Card 1: sentence shown with highlighted word (case-insensitive match at start)
      const firstPost = page.getByTestId("card-post").first();
      await expect(firstPost.getByTestId("card-post-sentence")).toContainText(
        "Actually, I moved here last year.",
      );
      await expect(firstPost.getByTestId("highlighted-word")).toHaveText(
        "Actually",
      );
      await expect(
        firstPost.getByTestId("card-post-fallback-word"),
      ).toHaveCount(0);
      await expect(firstPost).not.toContainText(
        "Na verdade, eu me mudei para cá no ano passado.",
      );
      await expect(firstPost.getByTestId("usage-note")).toHaveCount(0);
      // Cards have no audio yet, so the play button must stay hidden.
      await expect(
        firstPost.getByRole("button", { name: /Reproduzir áudio/i }),
      ).toHaveCount(0);

      // Tap to reveal sentence translation, word translation, and usage note
      await firstPost
        .getByRole("button", { name: "Mostrar tradução" })
        .click();
      await expect(firstPost).toContainText(
        "Na verdade, eu me mudei para cá no ano passado.",
      );
      await expect(firstPost).toContainText("actually:");
      await expect(firstPost).toContainText("na verdade");
      await expect(firstPost.getByTestId("usage-note")).toContainText(
        "Falso cognato: significa na verdade, não atualmente (currently).",
      );

      // Card 2: missing word in sentence shows sentence + word below it, and no usage note
      const secondPost = page.getByTestId("card-post").nth(1);
      await expect(secondPost.getByTestId("card-post-sentence")).toContainText(
        "She takes the train to work every morning.",
      );
      await expect(secondPost.getByTestId("highlighted-word")).toHaveCount(0);
      await expect(
        secondPost.getByTestId("card-post-fallback-word"),
      ).toHaveText("commute");
      await secondPost
        .getByRole("button", { name: "Mostrar tradução" })
        .click();
      await expect(secondPost).toContainText(
        "Ela pega o trem para o trabalho todas as manhãs.",
      );
      await expect(secondPost).toContainText("trajeto diário");
      await expect(secondPost.getByTestId("usage-note")).toHaveCount(0);

      // Report card 1 behind confirm dialog (no free-text field) -> 204 toast + disabled button + card stays
      await firstPost.getByTestId("card-actions-toggle").click();
      await firstPost.getByTestId("card-report-button").click();
      const reportDialog = page.getByTestId("report-card-dialog");
      await expect(reportDialog).toBeVisible();
      await expect(reportDialog.getByRole("textbox")).toHaveCount(0);
      await reportDialog.getByTestId("report-confirm-button").click();

      await expect(reportDialog).toHaveCount(0);
      await expect(page.getByTestId("toast")).toContainText(
        "Obrigado! Este card foi sinalizado para revisão.",
      );
      await firstPost.getByTestId("card-actions-toggle").click();
      await expect(firstPost.getByTestId("card-report-button")).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(firstPost).toBeVisible();

      // Report card 2 -> 429 explains daily report limit was reached
      await secondPost.getByTestId("card-actions-toggle").click();
      await secondPost.getByTestId("card-report-button").click();
      await expect(reportDialog).toBeVisible();
      await reportDialog.getByTestId("report-confirm-button").click();
      await expect(
        reportDialog.getByTestId("report-dialog-error"),
      ).toContainText("limite diário");
      await reportDialog.getByRole("button", { name: "Cancelar" }).click();
      await expect(reportDialog).toHaveCount(0);
      await secondPost.getByTestId("card-actions-toggle").click();
      await expect(secondPost.getByTestId("card-report-button")).toBeEnabled();
      await page.keyboard.press("Escape");

      const feedHasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(feedHasOverflow).toBe(false);

      // Navigate to story review from DailyProgressHeader
      await page.getByTestId("daily-reviews-link").click();
      await expect(page).toHaveURL(/\/review$/);

      await expect(page.getByTestId("story-card-front")).toHaveText(
        "Good morning, everyone!",
      );
      await expect(
        page.getByTestId("story-card-front").getByTestId("highlighted-word"),
      ).toHaveText("morning");
      await expect(page.getByTestId("story-progress-counter")).toHaveText(
        "1 / 2",
      );
      await expect(page.getByTestId("story-card-revealed")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: /Reproduzir áudio/i }),
      ).toHaveCount(0);

      // Tap to reveal sentence translation, word translation, and usage note
      await page.getByTestId("story-reveal-button").click();
      await expect(page.getByTestId("story-card-revealed")).toContainText(
        "Bom dia, pessoal!",
      );
      await expect(page.getByTestId("story-card-revealed")).toContainText(
        "manhã",
      );
      await expect(
        page.getByTestId("story-card-revealed").getByTestId("usage-note"),
      ).toContainText("Cumprimento usado antes do meio-dia.");

      const reviewHasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(reviewHasOverflow).toBe(false);

      await expect(page.getByTestId("story-grade-good")).toContainText(
        "Entendi",
      );

      // ArrowRight => good
      await page.keyboard.press("ArrowRight");
      await expect(page.getByTestId("story-feedback")).toContainText(
        "Volta em 3 dias",
      );
      await expect(page.getByTestId("story-card-front")).toHaveText(
        "Thank you very much for your help.",
      );
      await expect(page.getByTestId("story-progress-counter")).toHaveText(
        "2 / 2",
      );

      // ArrowLeft => again on last card triggers queue refetch and shows next review time
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByTestId("story-review-empty")).toBeVisible();
      await expect(page.getByTestId("story-feedback")).toContainText(
        "Volta em 10 minutos",
      );
      await expect(page.getByTestId("story-review-empty")).toContainText(
        "Próxima revisão em 8 minutos",
      );
      await expect(page.getByTestId("story-review-empty")).not.toContainText(
        "Volte amanhã",
      );

      expect(todayCallCount).toBeGreaterThanOrEqual(2);
      expect(reportPayloads).toEqual([
        { card_id: CARD_NEW_1 },
        { card_id: CARD_NEW_2 },
      ]);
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
      "Good morning, everyone!",
    );
    await page.getByTestId("story-grade-good").click();

    await expect(page.getByTestId("story-feedback")).toContainText(
      "Este card ainda não está vencido para revisão.",
    );
    await expect(page.getByTestId("story-card-front")).toHaveText(
      "Thank you very much for your help.",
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
      const procedures = getTrpcProcedures(url);
      if (
        procedures.length > 0 &&
        procedures.every(
          (p) => p === "srs.today" || p === "feed.usage" || p === "quota.audio",
        )
      ) {
        let sawError = false;
        const items = procedures.map((proc) => {
          if (proc === "srs.today") {
            attempts += 1;
            if (attempts === 1) {
              sawError = true;
              return {
                error: {
                  message: "TEMPORARILY_UNAVAILABLE",
                  code: -32000,
                  data: {
                    code: "SERVICE_UNAVAILABLE",
                    httpStatus: 503,
                    path: "srs.today",
                  },
                },
              };
            }
            return { result: { data: EMPTY_TODAY_QUEUE } };
          }
          if (proc === "quota.audio") {
            return { result: { data: SAMPLE_AUDIO_QUOTA } };
          }
          return { result: { data: SAMPLE_USAGE } };
        });

        await route.fulfill({
          status: sawError && procedures.length === 1 ? 503 : 200,
          contentType: "application/json",
          body: JSON.stringify(items),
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

  for (const viewport of VIEWPORTS) {
    test(`renders accessible study navigation and lazy catalog audio (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      const CATALOG_AUDIO_ID = "55555555-5555-4555-8555-555555555555";
      const mockCatalogAudioUrl =
        "https://audio.cardfeed.example/catalog/actually-example.wav";
      let audioUrlCalls = 0;
      let wavFetches = 0;

      // Small valid 16-bit mono PCM WAV (~0.15s of silence) for Chromium playback.
      const sampleRate = 8000;
      const numSamples = 1200;
      const dataSize = numSamples * 2;
      const silentWav = Buffer.alloc(44 + dataSize);
      silentWav.write("RIFF", 0);
      silentWav.writeUInt32LE(36 + dataSize, 4);
      silentWav.write("WAVE", 8);
      silentWav.write("fmt ", 12);
      silentWav.writeUInt32LE(16, 16);
      silentWav.writeUInt16LE(1, 20);
      silentWav.writeUInt16LE(1, 22);
      silentWav.writeUInt32LE(sampleRate, 24);
      silentWav.writeUInt32LE(sampleRate * 2, 28);
      silentWav.writeUInt16LE(2, 32);
      silentWav.writeUInt16LE(16, 34);
      silentWav.write("data", 36);
      silentWav.writeUInt32LE(dataSize, 40);

      await page.route(mockCatalogAudioUrl, async (route) => {
        wavFetches += 1;
        await route.fulfill({
          status: 200,
          contentType: "audio/wav",
          headers: {
            "Accept-Ranges": "bytes",
            "Content-Length": String(silentWav.length),
          },
          body: silentWav,
        });
      });

      const queueWithCatalogAudio = {
        ...SAMPLE_TODAY_QUEUE,
        new: [
          {
            ...SAMPLE_TODAY_QUEUE.new[0]!,
            audio_asset_id: "66666666-6666-4666-8666-666666666666",
            example_audio_asset_id: CATALOG_AUDIO_ID,
          },
          {
            ...SAMPLE_TODAY_QUEUE.new[1]!,
            audio_asset_id: null,
            example_audio_asset_id: null,
          },
        ],
      };

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (route.request().method() === "GET" && procedures.length > 0) {
          let sawAudioError = false;
          const items = procedures.map((proc) => {
            if (proc === "srs.today") {
              return { result: { data: queueWithCatalogAudio } };
            }
            if (proc === "feed.usage") {
              return { result: { data: SAMPLE_USAGE } };
            }
            if (proc === "quota.audio") {
              return { result: { data: SAMPLE_AUDIO_QUOTA } };
            }
            if (proc === "changelog.list") {
              return { result: { data: { entries: [] } } };
            }
            if (proc === "audio.url") {
              audioUrlCalls += 1;
              if (audioUrlCalls === 1) {
                sawAudioError = true;
                return {
                  error: {
                    message: "STORAGE_UNAVAILABLE",
                    code: -32000,
                    data: {
                      code: "SERVICE_UNAVAILABLE",
                      httpStatus: 503,
                      path: "audio.url",
                    },
                  },
                };
              }
              return { result: { data: { url: mockCatalogAudioUrl } } };
            }
            return { result: { data: null } };
          });

          await route.fulfill({
            status: sawAudioError && procedures.length === 1 ? 503 : 200,
            contentType: "application/json",
            body: JSON.stringify(items),
          });
          return;
        }

        await route.continue();
      });

      const response = await page.goto("/feed");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      const mobileNav = page.getByTestId("mobile-bottom-nav");
      const desktopNav = page.getByTestId("desktop-top-nav");

      if (viewport.width < 768) {
        await expect(mobileNav).toBeVisible();
        await expect(desktopNav).toBeHidden();

        const tabs = mobileNav.locator("a");
        await expect(tabs).toHaveCount(5);
        await expect(mobileNav.locator('a[aria-current="page"]')).toHaveText(
          "Feed",
        );

        for (let i = 0; i < 5; i += 1) {
          const box = await tabs.nth(i).boundingBox();
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        }

        // Fixed bottom bar must not overlap the bottom-most card after scrolling down.
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const navBox = await mobileNav.boundingBox();
        const lastCardBox = await page
          .getByTestId("card-post")
          .last()
          .boundingBox();
        expect(navBox).not.toBeNull();
        expect(lastCardBox).not.toBeNull();
        expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(
          navBox!.y + 2,
        );
      } else {
        await expect(desktopNav).toBeVisible();
        await expect(mobileNav).toBeHidden();
        await expect(desktopNav.locator('a[aria-current="page"]')).toHaveText(
          "Feed",
        );
      }

      // Catalog audio must be fetched lazily: zero audio.url calls on initial load.
      expect(audioUrlCalls).toBe(0);

      const firstPost = page.getByTestId("card-post").nth(0);
      const secondPost = page.getByTestId("card-post").nth(1);
      const playButton = firstPost.getByTestId("card-audio-button");

      await expect(playButton).toBeVisible();
      await expect(secondPost.getByTestId("card-audio-button")).toHaveCount(0);

      const playBox = await playButton.boundingBox();
      expect(playBox?.height ?? 0).toBeGreaterThanOrEqual(44);

      // First click hits 503 STORAGE_UNAVAILABLE -> shows short message and card remains usable.
      await playButton.click();
      await expect(firstPost.getByTestId("card-audio-error")).toBeVisible();
      await firstPost
        .getByRole("button", { name: "Mostrar tradução" })
        .click();
      await expect(firstPost).toContainText("na verdade");

      // Retry succeeds lazily and mounts playable <audio> for the mocked catalog asset.
      await playButton.click();
      const audioEl = firstPost.locator("audio");
      await expect(audioEl).toHaveAttribute("src", mockCatalogAudioUrl);
      await expect.poll(() => audioUrlCalls).toBe(2);
      await expect.poll(() => wavFetches).toBeGreaterThanOrEqual(1);
      await expect
        .poll(async () =>
          audioEl.evaluate((el: HTMLAudioElement) => ({
            loaded: el.readyState >= 1,
            hasDuration: Number.isFinite(el.duration) && el.duration > 0,
            hasError: el.error !== null,
          })),
        )
        .toEqual({ loaded: true, hasDuration: true, hasError: false });

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    });
  }

  test("shows relative due_at message when grading in feed and auto-refreshes when next_review_at arrives (360px)", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let remainingNew = [...SAMPLE_TODAY_QUEUE.new];
    let feedNextReviewAt: string | null = null;
    let reviewAutoRefetchCount = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      const procedures = getTrpcProcedures(url);

      if (
        route.request().method() === "GET" &&
        procedures.length > 0 &&
        procedures.every(
          (p) =>
            p === "srs.today" ||
            p === "feed.usage" ||
            p === "quota.audio" ||
            p === "changelog.list",
        )
      ) {
        const items = procedures.map((proc) => {
          if (proc === "srs.today") {
            if (page.url().includes("/review")) {
              reviewAutoRefetchCount += 1;
              if (reviewAutoRefetchCount === 1) {
                return {
                  result: {
                    data: {
                      ...EMPTY_TODAY_QUEUE,
                      next_review_at: new Date(
                        Date.now() + 1200,
                      ).toISOString(),
                    },
                  },
                };
              }
              return {
                result: {
                  data: {
                    ...EMPTY_TODAY_QUEUE,
                    reviews: [SAMPLE_TODAY_QUEUE.reviews[0]!],
                    reviews_total: 1,
                    next_review_at: null,
                  },
                },
              };
            }

            return {
              result: {
                data: {
                  ...SAMPLE_TODAY_QUEUE,
                  new: remainingNew,
                  reviews: [],
                  reviews_total: 0,
                  next_review_at: feedNextReviewAt,
                },
              },
            };
          }
          if (proc === "quota.audio") {
            return { result: { data: SAMPLE_AUDIO_QUOTA } };
          }
          if (proc === "changelog.list") {
            return { result: { data: { entries: [] } } };
          }
          return { result: { data: SAMPLE_USAGE } };
        });

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(items),
        });
        return;
      }

      if (url.includes("srs.review")) {
        const parsedBody = route.request().postDataJSON() as Record<
          string,
          { card_id: string; grade: "again" | "good" }
        >;
        const item = parsedBody["0"]!;
        remainingNew = remainingNew.filter((c) => c.card_id !== item.card_id);
        const offsetMs =
          item.grade === "again"
            ? 10 * 60 * 1000
            : 3 * 24 * 60 * 60 * 1000;
        const dueAt = new Date(Date.now() + offsetMs).toISOString();
        if (item.grade === "again") {
          feedNextReviewAt = new Date(Date.now() + 8 * 60 * 1000).toISOString();
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({ card_id: item.card_id, due_at: dueAt }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/feed");
    const firstPost = page.getByTestId("card-post").first();
    await expect(firstPost.getByTestId("card-grade-good")).toContainText(
      "Entendi",
    );

    // Grade first card as "De novo" -> shows "Volta em 10 minutos"
    await firstPost.getByTestId("card-grade-again").click();
    await expect(page.getByTestId("toast")).toContainText(
      "Volta em 10 minutos",
    );

    // Grade second card as "Entendi" -> shows "Volta em 3 dias" and feed empty state with next_review_at
    await page.getByTestId("card-post").first().getByTestId("card-grade-good").click();
    await expect(page.getByTestId("toast")).toContainText("Volta em 3 dias");
    await expect(page.getByTestId("feed-empty")).toBeVisible();
    await expect(page.getByTestId("feed-empty")).toContainText(
      "Próxima revisão em 8 minutos",
    );
    await expect(page.getByTestId("feed-empty")).not.toContainText(
      "Volte amanhã",
    );

    const feedHasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(feedHasOverflow).toBe(false);

    // Navigate to /review where next_review_at is ~1.2s in the future -> auto-refreshes once and reveals the card
    await page.goto("/review");
    await expect(page.getByTestId("story-review-empty")).toBeVisible();
    await expect(page.getByTestId("story-review-empty")).toContainText(
      "Próxima revisão em",
    );

    await expect(page.getByTestId("story-card-front")).toHaveText(
      "Good morning, everyone!",
      { timeout: 6000 },
    );
    expect(reviewAutoRefetchCount).toBe(2);
  });
});
