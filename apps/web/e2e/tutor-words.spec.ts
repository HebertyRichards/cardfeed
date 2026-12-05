import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Response,
} from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "desktop", width: 1280, height: 800 },
] as const;

const CARD_OFFICIAL = "11111111-1111-4111-8111-111111111111";
const CARD_PERSONAL = "55555555-5555-4555-8555-555555555555";
const CARD_REV_PERSONAL = "66666666-6666-4666-8666-666666666666";
const MSG_Q_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MSG_R_1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const OFFICIAL_CARD = {
  card_id: CARD_OFFICIAL,
  source: "official" as const,
  level: "A1" as const,
  front: "actually",
  back: "na verdade",
  example: "Actually, I moved here last year.",
  example_back: "Na verdade, eu me mudei para cá no ano passado.",
  usage_note:
    "Falso cognato: significa na verdade, não atualmente (currently).",
};

const PERSONAL_CARD = {
  card_id: CARD_PERSONAL,
  source: "personal" as const,
  level: "A1" as const,
  front: "serendipity",
  back: "acaso feliz",
  example: "Finding that bookshop was pure serendipity.",
  example_back: "Encontrar aquela livraria foi um puro acaso feliz.",
  usage_note: null,
};

const REVIEW_PERSONAL_CARD = {
  card_id: CARD_REV_PERSONAL,
  source: "personal" as const,
  level: "A1" as const,
  front: "resilient",
  back: "resiliente",
  example: "She is remarkably resilient under pressure.",
  example_back: "Ela é notavelmente resiliente sob pressão.",
  usage_note: null,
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

async function assertNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);
}

async function setSessionCookie(context: BrowserContext) {
  await context.addCookies([
    {
      name: "cardfeed_session",
      value: "e2e-tutor-words-session",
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

test.describe("AI tutor drawer, usage badge, AI-down states and personal words", () => {
  test("redirects unauthenticated visitors from /words to /login with internal next", async ({
    page,
  }) => {
    await page.goto("/words");
    await expect(page).toHaveURL(/\/login\?next=%2Fwords$/);
  });

  for (const viewport of VIEWPORTS) {
    test(`tutor drawer sends message, 503 keeps text, add and delete personal word (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      let personalWords: (typeof PERSONAL_CARD)[] = [];
      let chatUsed = 3;
      let wordsUsed = 0;
      let sendAttempts = 0;
      const sentMessages: Array<{ card_id: string; text: string }> = [];
      const addedWords: Array<{ language: string; word: string }> = [];
      const deletedCardIds: string[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (route.request().method() === "GET" && procedures.length > 0) {
          const items = procedures.map((proc) => {
            if (proc === "srs.today") {
              return {
                result: {
                  data: {
                    date: "2026-12-01",
                    level: "A1",
                    new_limit: 5,
                    released_today: 1,
                    new: [OFFICIAL_CARD, ...personalWords],
                    reviews: [REVIEW_PERSONAL_CARD],
                    reviews_total: 1,
                    next_review_at: null,
                  },
                },
              };
            }

            if (proc === "feed.usage") {
              return {
                result: {
                  data: {
                    chat: {
                      used: chatUsed,
                      limit: 20,
                      resets_at: "2026-12-02T03:00:00Z",
                    },
                    words: {
                      used: wordsUsed,
                      limit: 3,
                      resets_at: "2026-12-02T03:00:00Z",
                    },
                  },
                },
              };
            }

            if (proc === "quota.audio") {
              return {
                result: {
                  data: {
                    period: "day",
                    used: 2,
                    limit: 10,
                    resets_at: "2026-12-02T03:00:00Z",
                    promo_credits: 0,
                    promo_expires_at: null,
                  },
                },
              };
            }

            if (proc === "feed.messages") {
              return {
                result: {
                  data: { messages: [] },
                },
              };
            }

            if (proc === "srs.words") {
              return {
                result: {
                  data: { words: personalWords },
                },
              };
            }

            return { result: { data: null } };
          });

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(items),
          });
          return;
        }

        if (url.includes("feed.sendMessage")) {
          const body = route.request().postDataJSON() as Record<
            string,
            { card_id: string; text: string }
          >;
          const item = body["0"]!;
          sentMessages.push(item);
          sendAttempts += 1;

          // First attempt simulates 503 AI_UNAVAILABLE: must keep typed text in input.
          if (sendAttempts === 1) {
            await route.fulfill({
              status: 503,
              contentType: "application/json",
              body: trpcBatchError(
                "AI_UNAVAILABLE",
                "SERVICE_UNAVAILABLE",
                503,
                "feed.sendMessage",
              ),
            });
            return;
          }

          chatUsed += 1;
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              question: {
                id: MSG_Q_1,
                role: "learner",
                text: item.text,
                created_at: "2026-12-01T15:00:00Z",
              },
              reply: {
                id: MSG_R_1,
                role: "tutor",
                text: "Use <b>actually</b> to mean 'na verdade'.",
                created_at: "2026-12-01T15:00:01Z",
              },
            }),
          });
          return;
        }

        if (url.includes("srs.addWord")) {
          const body = route.request().postDataJSON() as Record<
            string,
            { language: string; word: string }
          >;
          const item = body["0"]!;
          addedWords.push(item);

          if (personalWords.some((w) => w.front === item.word)) {
            await route.fulfill({
              status: 409,
              contentType: "application/json",
              body: trpcBatchError(
                "WORD_EXISTS",
                "CONFLICT",
                409,
                "srs.addWord",
              ),
            });
            return;
          }

          personalWords = [PERSONAL_CARD];
          wordsUsed += 1;
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess(PERSONAL_CARD),
          });
          return;
        }

        if (url.includes("srs.deleteWord")) {
          const body = route.request().postDataJSON() as Record<
            string,
            { card_id: string }
          >;
          const item = body["0"]!;
          deletedCardIds.push(item.card_id);
          personalWords = personalWords.filter(
            (w) => w.card_id !== item.card_id,
          );

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({ deleted: true }),
          });
          return;
        }

        await route.continue();
      });

      const feedResponse = await page.goto("/feed");
      expect(feedResponse?.status()).toBe(200);
      assertSecurityHeaders(feedResponse);
      await assertNoHorizontalOverflow(page);

      // Usage badge shows tutor messages & words left today and reset time.
      await expect(page.getByTestId("ai-usage-chat")).toContainText("17");
      await expect(page.getByTestId("ai-usage-words")).toContainText("3");
      await expect(page.getByTestId("ai-usage-reset")).toBeVisible();

      // Open the card's tutor drawer via the compact card actions menu.
      const actionsToggle = page.getByTestId("card-actions-toggle").first();
      const toggleBox = await actionsToggle.boundingBox();
      expect(toggleBox?.height ?? 0).toBeGreaterThanOrEqual(44);
      await actionsToggle.click();
      const tutorTrigger = page.getByTestId("card-tutor-button").first();
      const triggerBox = await tutorTrigger.boundingBox();
      expect(triggerBox?.height ?? 0).toBeGreaterThanOrEqual(44);
      await tutorTrigger.click();

      const drawer = page.getByTestId("tutor-drawer");
      await expect(drawer).toBeVisible();
      await expect(drawer.getByTestId("tutor-thread-empty")).toBeVisible();

      const msgInput = drawer.getByTestId("tutor-message-input");
      const msgFontSize = await msgInput.evaluate(
        (el) => getComputedStyle(el).fontSize,
      );
      expect(msgFontSize).toBe("16px");

      const sendButton = drawer.getByTestId("tutor-send-button");
      const sendBox = await sendButton.boundingBox();
      expect(sendBox?.height ?? 0).toBeGreaterThanOrEqual(48);

      // Keyboard focus stays trapped inside the open drawer.
      await msgInput.focus();
      await page.keyboard.press("Tab");
      const focusInsideDrawer = await page.evaluate(() => {
        const drawerEl = document.querySelector('[data-testid="tutor-drawer"]');
        return Boolean(drawerEl && drawerEl.contains(document.activeElement));
      });
      expect(focusInsideDrawer).toBe(true);

      // First send triggers 503 AI_UNAVAILABLE: message stays in input for retry.
      const questionText = "Pode dar outro exemplo com actually?";
      await msgInput.fill(questionText);
      await sendButton.click();

      await expect(drawer.getByTestId("tutor-send-error")).toContainText(
        "Tutor indisponível, tente novamente.",
      );
      await expect(msgInput).toHaveValue(questionText);

      // Retry succeeds: appends question + plain-text tutor reply, clears input, updates usage.
      await sendButton.click();
      await expect(drawer.getByTestId("tutor-message-learner")).toContainText(
        questionText,
      );
      const tutorBubble = drawer.getByTestId("tutor-message-tutor");
      await expect(tutorBubble).toContainText(
        "Use <b>actually</b> to mean 'na verdade'.",
      );
      // Verify AI output is rendered strictly as text, never parsed as HTML.
      await expect(tutorBubble.locator("b")).toHaveCount(0);
      await expect(msgInput).toHaveValue("");
      await expect(page.getByTestId("ai-usage-chat")).toContainText("16");

      // Escape closes the drawer.
      await page.keyboard.press("Escape");
      await expect(drawer).toHaveCount(0);

      // Add a personal word from the feed (expands from compact entry row).
      await expect(page.getByTestId("add-word-input")).toHaveCount(0);
      await page.getByTestId("add-word-toggle").click();
      const wordInput = page.getByTestId("add-word-input");
      const wordFontSize = await wordInput.evaluate(
        (el) => getComputedStyle(el).fontSize,
      );
      expect(wordFontSize).toBe("16px");

      const wordSubmit = page.getByTestId("add-word-submit");
      const wordSubmitBox = await wordSubmit.boundingBox();
      expect(wordSubmitBox?.height ?? 0).toBeGreaterThanOrEqual(48);

      await wordInput.fill("serendipity");
      await wordSubmit.click();

      await expect(page.getByTestId("toast")).toContainText(
        "Palavra adicionada ao seu feed de hoje.",
      );
      await expect(wordInput).toHaveValue("");
      await expect(page.getByTestId("ai-usage-words")).toContainText("2");

      // Personal card appears on the feed with the personal tag and no report button.
      const personalFeedCard = page.locator(
        `[data-testid="card-post"][data-card-id="${CARD_PERSONAL}"]`,
      );
      await expect(personalFeedCard).toBeVisible();
      await expect(
        personalFeedCard.getByTestId("card-personal-tag"),
      ).toHaveText("Pessoal");
      await personalFeedCard.getByTestId("card-actions-toggle").click();
      await expect(
        personalFeedCard.getByTestId("card-report-button"),
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await assertNoHorizontalOverflow(page);

      // Navigate to /words, verify the saved card, then delete behind confirm dialog.
      await page.getByTestId("add-word-view-all").click();
      await expect(page).toHaveURL(/\/words$/);
      await assertNoHorizontalOverflow(page);

      const savedWordCard = page.getByTestId("personal-word-card").first();
      await expect(savedWordCard).toContainText("serendipity");
      await expect(savedWordCard.getByTestId("word-personal-tag")).toHaveText(
        "Pessoal",
      );

      // Duplicate add shows 409 WORD_EXISTS error.
      await page.getByTestId("add-word-input").fill("serendipity");
      await page.getByTestId("add-word-submit").click();
      await expect(page.getByTestId("add-word-error")).toContainText(
        "já está na sua lista",
      );

      // Delete behind confirm dialog.
      await savedWordCard.getByTestId("word-delete-button").click();
      const deleteDialog = page.getByTestId("delete-word-dialog");
      await expect(deleteDialog).toBeVisible();
      await deleteDialog.getByTestId("delete-word-confirm-button").click();

      await expect(deleteDialog).toHaveCount(0);
      await expect(page.getByTestId("words-empty")).toBeVisible();

      // Story review shows personal tag and opens the tutor drawer.
      const reviewResponse = await page.goto("/review");
      expect(reviewResponse?.status()).toBe(200);
      assertSecurityHeaders(reviewResponse);
      await expect(page.getByTestId("story-personal-tag")).toHaveText(
        "Pessoal",
      );
      await page.getByTestId("story-tutor-button").click();
      await expect(page.getByTestId("tutor-drawer")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("tutor-drawer")).toHaveCount(0);

      expect(sentMessages).toEqual([
        { card_id: CARD_OFFICIAL, text: questionText },
        { card_id: CARD_OFFICIAL, text: questionText },
      ]);
      expect(addedWords).toEqual([
        { language: "en-US", word: "serendipity" },
        { language: "en-US", word: "serendipity" },
      ]);
      expect(deletedCardIds).toEqual([CARD_PERSONAL]);
    });
  }

  test("handles 429 limit reached, 403 unverified email link, and keeps studying working when AI is down", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let sendCount = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      const procedures = getTrpcProcedures(url);

      if (route.request().method() === "GET" && procedures.length > 0) {
        const items = procedures.map((proc) => {
          if (proc === "srs.today") {
            return {
              result: {
                data: {
                  date: "2026-12-01",
                  level: "A1",
                  new_limit: 5,
                  released_today: 1,
                  new: [OFFICIAL_CARD],
                  reviews: [],
                  reviews_total: 0,
                  next_review_at: null,
                },
              },
            };
          }

          if (proc === "feed.usage") {
            return {
              error: {
                message: "AI_UNAVAILABLE",
                code: -32000,
                data: {
                  code: "SERVICE_UNAVAILABLE",
                  httpStatus: 503,
                  path: "feed.usage",
                },
              },
            };
          }

          if (proc === "feed.messages") {
            return { result: { data: { messages: [] } } };
          }

          if (proc === "quota.audio") {
            return {
              result: {
                data: {
                  period: "week",
                  used: 1,
                  limit: 10,
                  resets_at: "2026-12-07T03:00:00Z",
                  promo_credits: 0,
                  promo_expires_at: null,
                },
              },
            };
          }

          return { result: { data: null } };
        });

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(items),
        });
        return;
      }

      if (url.includes("feed.sendMessage")) {
        sendCount += 1;
        if (sendCount === 1) {
          await route.fulfill({
            status: 429,
            contentType: "application/json",
            body: trpcBatchError(
              "AI_LIMIT_REACHED",
              "TOO_MANY_REQUESTS",
              429,
              "feed.sendMessage",
            ),
          });
          return;
        }

        await route.fulfill({
          status: 403,
          contentType: "application/json",
          body: trpcBatchError(
            "EMAIL_NOT_VERIFIED",
            "FORBIDDEN",
            403,
            "feed.sendMessage",
          ),
        });
        return;
      }

      if (url.includes("srs.review")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            card_id: CARD_OFFICIAL,
            due_at: "2026-12-02T03:00:00Z",
          }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/feed");

    // AI usage endpoint is down, yet the feed still renders and works.
    await expect(page.getByTestId("ai-usage-unavailable")).toBeVisible();
    await expect(page.getByTestId("card-post")).toHaveCount(1);

    // 429 AI_LIMIT_REACHED and 403 EMAIL_NOT_VERIFIED link inside tutor drawer.
    await page.getByTestId("card-actions-toggle").first().click();
    await page.getByTestId("card-tutor-button").click();
    const drawer = page.getByTestId("tutor-drawer");
    await drawer.getByTestId("tutor-message-input").fill("First question");
    await drawer.getByTestId("tutor-send-button").click();
    await expect(drawer.getByTestId("tutor-send-error")).toContainText(
      "limite diário",
    );

    await drawer.getByTestId("tutor-send-button").click();
    await expect(drawer.getByTestId("tutor-send-error")).toContainText(
      "Confirme seu e-mail",
    );
    await expect(
      drawer.getByTestId("tutor-verify-email-link"),
    ).toHaveAttribute("href", "/account");

    await page.keyboard.press("Escape");

    // Studying (revealing translation and grading) still works while AI is down.
    const post = page.getByTestId("card-post").first();
    await post.getByRole("button", { name: "Mostrar tradução" }).click();
    await expect(post).toContainText("na verdade");
    await post.getByRole("button", { name: "Entendi" }).click();
  });

  for (const viewport of VIEWPORTS) {
    test(`listens to a tutor reply, shows audio quota with promo credits, and retries on AI_UNAVAILABLE (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      let audioUsed = 2;
      let listenAttempts = 0;
      let audioFetches = 0;
      const requestedMessageIds: string[] = [];
      const mockAudioUrl = "https://audio.cardfeed.example/tutor/reply-1.wav";

      // Small valid 16-bit mono PCM WAV (~0.15 s of silence) so Chromium decodes and loads it.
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

      await page.route(mockAudioUrl, async (route) => {
        audioFetches += 1;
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

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const procedures = getTrpcProcedures(url);

        if (route.request().method() === "GET" && procedures.length > 0) {
          const items = procedures.map((proc) => {
            if (proc === "srs.today") {
              return {
                result: {
                  data: {
                    date: "2026-12-01",
                    level: "A1",
                    new_limit: 5,
                    released_today: 1,
                    new: [OFFICIAL_CARD],
                    reviews: [],
                    reviews_total: 0,
                    next_review_at: null,
                  },
                },
              };
            }
            if (proc === "feed.usage") {
              return {
                result: {
                  data: {
                    chat: {
                      used: 1,
                      limit: 20,
                      resets_at: "2026-12-02T03:00:00Z",
                    },
                    words: {
                      used: 0,
                      limit: 3,
                      resets_at: "2026-12-02T03:00:00Z",
                    },
                  },
                },
              };
            }
            if (proc === "quota.audio") {
              return {
                result: {
                  data: {
                    period: "day",
                    used: audioUsed,
                    limit: 10,
                    resets_at: "2026-12-02T03:00:00Z",
                    promo_credits: 4,
                    promo_expires_at: "2026-12-20T15:00:00Z",
                  },
                },
              };
            }
            if (proc === "feed.messages") {
              return {
                result: {
                  data: {
                    messages: [
                      {
                        id: MSG_Q_1,
                        role: "learner",
                        text: "Como usar actually?",
                        created_at: "2026-12-01T15:00:00Z",
                      },
                      {
                        id: MSG_R_1,
                        role: "tutor",
                        text: "Use actually para dizer na verdade.",
                        created_at: "2026-12-01T15:00:01Z",
                      },
                    ],
                  },
                },
              };
            }
            return { result: { data: null } };
          });

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(items),
          });
          return;
        }

        if (url.includes("audio.tutorReply")) {
          const body = route.request().postDataJSON() as Record<
            string,
            { message_id: string }
          >;
          const item = body["0"]!;
          requestedMessageIds.push(item.message_id);
          listenAttempts += 1;

          if (listenAttempts === 1) {
            await route.fulfill({
              status: 503,
              contentType: "application/json",
              body: trpcBatchError(
                "AI_UNAVAILABLE",
                "SERVICE_UNAVAILABLE",
                503,
                "audio.tutorReply",
              ),
            });
            return;
          }

          audioUsed += 1;
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              audio_asset_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
              url: mockAudioUrl,
              expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            }),
          });
          return;
        }

        await route.continue();
      });

      const response = await page.goto("/feed");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);
      await assertNoHorizontalOverflow(page);

      // Audio quota badge shows remaining units, promo credits with expiry, and reset time.
      await expect(page.getByTestId("audio-quota-remaining")).toContainText(
        "8 de 10",
      );
      await expect(page.getByTestId("audio-quota-promo")).toContainText(
        "+4 créditos",
      );
      await expect(page.getByTestId("audio-quota-reset")).toBeVisible();

      // Open tutor drawer and click Listen on the tutor reply.
      await page.getByTestId("card-actions-toggle").first().click();
      await page.getByTestId("card-tutor-button").first().click();
      const drawer = page.getByTestId("tutor-drawer");
      await expect(drawer).toBeVisible();

      const listenBtn = drawer.getByTestId("tutor-listen-button");
      const listenBox = await listenBtn.boundingBox();
      expect(listenBox?.height ?? 0).toBeGreaterThanOrEqual(48);

      // First attempt fails with 503 AI_UNAVAILABLE (unit refunded) -> offers retry.
      await listenBtn.click();
      await expect(drawer.getByTestId("tutor-audio-error")).toContainText(
        "devolvida",
      );
      const retryBtn = drawer.getByTestId("tutor-audio-retry");
      await expect(retryBtn).toBeVisible();

      // Retry succeeds -> renders <audio>, loads the playable fixture, and updates quota badge.
      await retryBtn.click();
      const audioEl = drawer.locator("audio");
      await expect(audioEl).toHaveAttribute("src", mockAudioUrl);
      await expect
        .poll(() => audioFetches)
        .toBeGreaterThanOrEqual(1);
      await expect
        .poll(async () =>
          audioEl.evaluate((el: HTMLAudioElement) => ({
            loaded: el.readyState >= 1,
            hasDuration: Number.isFinite(el.duration) && el.duration > 0,
            hasError: el.error !== null,
          })),
        )
        .toEqual({ loaded: true, hasDuration: true, hasError: false });
      await expect(page.getByTestId("audio-quota-remaining")).toContainText(
        "7 de 10",
      );
      expect(requestedMessageIds).toEqual([MSG_R_1, MSG_R_1]);
      await assertNoHorizontalOverflow(page);
    });
  }

  test("shows quota-reached reset time and hides listen button when AUDIO_DISABLED", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let listenCall = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      const procedures = getTrpcProcedures(url);

      if (route.request().method() === "GET" && procedures.length > 0) {
        const items = procedures.map((proc) => {
          if (proc === "srs.today") {
            return {
              result: {
                data: {
                  date: "2026-12-01",
                  level: "A1",
                  new_limit: 5,
                  released_today: 1,
                  new: [OFFICIAL_CARD],
                  reviews: [],
                  reviews_total: 0,
                  next_review_at: null,
                },
              },
            };
          }
          if (proc === "feed.usage") {
            return {
              result: {
                data: {
                  chat: {
                    used: 2,
                    limit: 20,
                    resets_at: "2026-12-02T03:00:00Z",
                  },
                  words: {
                    used: 0,
                    limit: 3,
                    resets_at: "2026-12-02T03:00:00Z",
                  },
                },
              },
            };
          }
          if (proc === "quota.audio") {
            return {
              result: {
                data: {
                  period: "day",
                  used: 10,
                  limit: 10,
                  resets_at: "2026-12-02T03:00:00Z",
                  promo_credits: 0,
                  promo_expires_at: null,
                },
              },
            };
          }
          if (proc === "feed.messages") {
            return {
              result: {
                data: {
                  messages: [
                    {
                      id: MSG_R_1,
                      role: "tutor",
                      text: "Use actually para corrigir uma ideia.",
                      created_at: "2026-12-01T15:00:01Z",
                    },
                  ],
                },
              },
            };
          }
          return { result: { data: null } };
        });

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(items),
        });
        return;
      }

      if (url.includes("audio.tutorReply")) {
        listenCall += 1;
        if (listenCall === 1) {
          await route.fulfill({
            status: 429,
            contentType: "application/json",
            body: trpcBatchError(
              "AUDIO_QUOTA_REACHED",
              "TOO_MANY_REQUESTS",
              429,
              "audio.tutorReply",
            ),
          });
          return;
        }
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: trpcBatchError(
            "AUDIO_DISABLED",
            "SERVICE_UNAVAILABLE",
            503,
            "audio.tutorReply",
          ),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/feed");
    await expect(page.getByTestId("audio-quota-remaining")).toContainText(
      "0 de 10",
    );

    await page.getByTestId("card-actions-toggle").first().click();
    await page.getByTestId("card-tutor-button").first().click();
    const drawer = page.getByTestId("tutor-drawer");
    await expect(drawer).toBeVisible();

    const listenBtn = drawer.getByTestId("tutor-listen-button");
    await listenBtn.click();

    // 429 AUDIO_QUOTA_REACHED shows when the quota resets.
    const audioError = drawer.getByTestId("tutor-audio-error");
    await expect(audioError).toContainText("Sua cota de áudio acabou");
    await expect(audioError).toContainText("Renova");

    // Second click simulates 503 AUDIO_DISABLED: listen button disappears.
    await listenBtn.click();
    await expect(drawer.getByTestId("tutor-listen-button")).toHaveCount(0);
    await expect(drawer.getByTestId("tutor-audio-error")).toHaveCount(0);
  });
});
