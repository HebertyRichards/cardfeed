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

const DECK_ID_1 = "11111111-1111-4111-8111-111111111111";
const DECK_ID_2 = "22222222-2222-4222-8222-222222222222";
const PUBLIC_DECK_ID = "33333333-3333-4333-8333-333333333333";
const COPIED_DECK_ID = "44444444-4444-4444-8444-444444444444";
const CARD_LISTED_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARD_PENDING_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CARD_FLAGGED_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CARD_BLOCKED_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function assertSecurityHeaders(response: Response | null) {
  expect(response).not.toBeNull();
  const headers = response!.headers();
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["x-powered-by"]).toBeUndefined();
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
      value: "e2e-decks-session",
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

function trpcSuccess(url: string, data: unknown) {
  const isBatch = new URL(url).searchParams.get("batch") === "1";
  if (isBatch) {
    return JSON.stringify([{ result: { data } }]);
  }
  return JSON.stringify({ result: { data } });
}

function trpcError(
  url: string,
  message: string,
  code: string,
  httpStatus: number,
  path: string,
) {
  const err = {
    error: {
      message,
      code: -32000,
      data: { code, httpStatus, path },
    },
  };
  const isBatch = new URL(url).searchParams.get("batch") === "1";
  return JSON.stringify(isBatch ? [err] : err);
}

type MockDeck = {
  deck_id: string;
  language: string;
  kind: "custom" | "words";
  title: string;
  description: string | null;
  active: boolean;
  card_count: number;
  created_at: string;
  visibility: "private" | "public";
  public_state: "pending" | "listed" | "flagged" | "blocked" | null;
  block_category: string | null;
  appealed: boolean;
};

type MockCard = {
  card_id: string;
  deck_id: string;
  position: number;
  front: string;
  back: string;
  example: string;
  example_back: string;
  usage_note: string | null;
  register: "formal" | "neutral" | "informal" | "slang" | "vulgar";
  variety: string | null;
  public_state: "pending" | "listed" | "flagged" | "blocked" | null;
  block_category: string | null;
  appealed: boolean;
  review_verdict: "ok" | "likely_error" | "unsure" | null;
  review_register: "formal" | "neutral" | "informal" | "slang" | "vulgar" | null;
  review_suggestion: string | null;
  review_reason: string | null;
  review_disputed: boolean;
};

test.describe("user decks, editor, publish states, public search, and register badge", () => {
  test("redirects unauthenticated visitors from /decks to /login with internal next", async ({
    page,
  }) => {
    await page.goto("/decks");
    await expect(page).toHaveURL(/\/login\?next=%2Fdecks$/);
  });

  for (const viewport of VIEWPORTS) {
    test(`create, deck limit error, editor register/variety validation, publish states, appeal, unpublish, and public search (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      let myDecks: MockDeck[] = [];
      let deckCards: MockCard[] = [];
      let createAttempts = 0;

      const publicDecks = [
        {
          deck_id: PUBLIC_DECK_ID,
          language: "en-US",
          title: "Podcast Slang",
          description: "Everyday spoken expressions",
          card_count: 2,
        },
      ];

      await page.route("**/api/trpc/**", async (route) => {
        const req = route.request();
        const url = req.url();
        const procedures = getTrpcProcedures(url);

        if (req.method() === "GET" && procedures.length > 0) {
          const inputs = getTrpcBatchInputs(url);
          const items = procedures.map((proc, index) => {
            const input = inputs[String(index)] as
              | Record<string, unknown>
              | undefined;
            if (proc === "decks.list") {
              return { result: { data: { decks: myDecks } } };
            }
            if (proc === "decks.cards") {
              return { result: { data: { cards: deckCards } } };
            }
            if (proc === "decks.publicList") {
              const q =
                typeof input?.q === "string" ? input.q.toLowerCase() : "";
              const filtered = q
                ? publicDecks.filter(
                    (d) =>
                      d.title.toLowerCase().includes(q) ||
                      (d.description?.toLowerCase().includes(q) ?? false),
                  )
                : publicDecks;
              return { result: { data: { decks: filtered } } };
            }
            if (proc === "decks.publicCards") {
              return {
                result: {
                  data: {
                    deck: publicDecks[0],
                    cards: [
                      {
                        front: "spot on",
                        back: "na mosca",
                        example: "Your guess was spot on.",
                        example_back: "Seu palpite foi na mosca.",
                        usage_note: null,
                        register: "informal",
                        variety: "en-GB",
                      },
                    ],
                  },
                },
              };
            }
            if (proc === "changelog.list") {
              return { result: { data: { entries: [] } } };
            }
            if (proc === "srs.today") {
              return {
                result: {
                  data: {
                    date: "2026-12-01",
                    level: "A1",
                    new_limit: 5,
                    released_today: 1,
                    new: [
                      {
                        card_id: CARD_LISTED_ID,
                        source: "personal",
                        level: "A1",
                        front: "gonna",
                        back: "vou",
                        example: "I'm gonna head out soon.",
                        example_back: "Eu vou sair logo.",
                        usage_note: null,
                        register: "slang",
                      },
                    ],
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
                    chat: { used: 0, limit: 20, resets_at: "2026-12-02T00:00:00Z" },
                    words: { used: 0, limit: 3, resets_at: "2026-12-02T00:00:00Z" },
                  },
                },
              };
            }
            if (proc === "quota.audio") {
              return {
                result: {
                  data: {
                    plan: "free",
                    period: "week",
                    used: 0,
                    limit: 10,
                    remaining: 10,
                    resets_at: "2026-12-07T00:00:00Z",
                    promo_credits: 0,
                    promo_expires_at: null,
                    paused: false,
                  },
                },
              };
            }
            return { result: { data: {} } };
          });

          const isBatch = new URL(url).searchParams.get("batch") === "1";
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(isBatch ? items : items[0]),
          });
          return;
        }

        if (req.method() === "POST" && procedures.length === 1) {
          const proc = procedures[0]!;
          const rawBody = req.postDataJSON() as Record<string, unknown>;
          const payload = (
            rawBody && "0" in rawBody ? rawBody["0"] : rawBody
          ) as Record<string, unknown>;

          if (proc === "decks.create") {
            createAttempts += 1;
            if (createAttempts === 2) {
              await route.fulfill({
                status: 409,
                contentType: "application/json",
                body: trpcError(
                  url,
                  "DECK_LIMIT_REACHED",
                  "CONFLICT",
                  409,
                  proc,
                ),
              });
              return;
            }
            const created: MockDeck = {
              deck_id: createAttempts === 1 ? DECK_ID_1 : DECK_ID_2,
              language: String(payload.language ?? "en-US"),
              kind: "custom",
              title: String(payload.title),
              description:
                typeof payload.description === "string"
                  ? payload.description
                  : null,
              active: true,
              card_count: 0,
              created_at: "2026-12-01T12:00:00Z",
              visibility: "private",
              public_state: null,
              block_category: null,
              appealed: false,
            };
            myDecks = [...myDecks, created];
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, created),
            });
            return;
          }

          if (proc === "decks.addCard") {
            const added: MockCard = {
              card_id: CARD_FLAGGED_ID,
              deck_id: DECK_ID_1,
              position: deckCards.length + 1,
              front: String(payload.front),
              back: String(payload.back),
              example: String(payload.example),
              example_back: String(payload.example_back),
              usage_note:
                typeof payload.usage_note === "string"
                  ? payload.usage_note
                  : null,
              register: payload.register as MockCard["register"],
              variety: String(payload.variety),
              public_state: null,
              block_category: null,
              appealed: false,
              review_verdict: "likely_error",
              review_register: "slang",
              review_suggestion: "<b>Try plain text</b> instead",
              review_reason: "Register mismatch check.",
              review_disputed: false,
            };
            deckCards = [...deckCards, added];
            myDecks = myDecks.map((d) =>
              d.deck_id === DECK_ID_1
                ? { ...d, card_count: deckCards.length }
                : d,
            );
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, added),
            });
            return;
          }

          if (proc === "decks.disputeCard") {
            deckCards = deckCards.map((c) =>
              c.card_id === payload.card_id
                ? { ...c, review_disputed: true }
                : c,
            );
            const target = deckCards.find((c) => c.card_id === payload.card_id);
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, target),
            });
            return;
          }

          if (proc === "decks.publish") {
            myDecks = myDecks.map((d) =>
              d.deck_id === DECK_ID_1
                ? {
                    ...d,
                    visibility: "public",
                    public_state: "blocked",
                    block_category: "spam",
                    appealed: false,
                    card_count: 4,
                  }
                : d,
            );
            deckCards = [
              {
                card_id: CARD_LISTED_ID,
                deck_id: DECK_ID_1,
                position: 1,
                front: "cool",
                back: "legal",
                example: "That sounds cool.",
                example_back: "Isso parece legal.",
                usage_note: null,
                register: "informal",
                variety: "en-US",
                public_state: "listed",
                block_category: null,
                appealed: false,
                review_verdict: "ok",
                review_register: "informal",
                review_suggestion: null,
                review_reason: null,
                review_disputed: false,
              },
              {
                card_id: CARD_PENDING_ID,
                deck_id: DECK_ID_1,
                position: 2,
                front: "chill",
                back: "tranquilo",
                example: "Let's just chill tonight.",
                example_back: "Vamos só relaxar hoje à noite.",
                usage_note: null,
                register: "informal",
                variety: "en-US",
                public_state: "pending",
                block_category: null,
                appealed: false,
                review_verdict: null,
                review_register: null,
                review_suggestion: null,
                review_reason: null,
                review_disputed: false,
              },
              {
                ...deckCards[0]!,
                public_state: "flagged",
              },
              {
                card_id: CARD_BLOCKED_ID,
                deck_id: DECK_ID_1,
                position: 4,
                front: "contact",
                back: "contato",
                example: "Call 555-123-4567 for contact.",
                example_back: "Ligue para contato.",
                usage_note: null,
                register: "neutral",
                variety: "en-US",
                public_state: "blocked",
                block_category: "personal_data",
                appealed: false,
                review_verdict: null,
                review_register: null,
                review_suggestion: null,
                review_reason: null,
                review_disputed: false,
              },
            ];
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, {
                deck: myDecks[0],
                listed: 1,
                pending: 1,
                flagged: 1,
                blocked: 1,
              }),
            });
            return;
          }

          if (proc === "decks.appealCard") {
            deckCards = deckCards.map((c) =>
              c.card_id === payload.card_id ? { ...c, appealed: true } : c,
            );
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, { appealed: true }),
            });
            return;
          }

          if (proc === "decks.appealDeck") {
            await route.fulfill({
              status: 409,
              contentType: "application/json",
              body: trpcError(
                url,
                "APPEAL_NOT_ALLOWED",
                "CONFLICT",
                409,
                proc,
              ),
            });
            return;
          }

          if (proc === "decks.unpublish") {
            myDecks = myDecks.map((d) =>
              d.deck_id === DECK_ID_1
                ? {
                    ...d,
                    visibility: "private",
                    public_state: null,
                    block_category: null,
                    appealed: false,
                  }
                : d,
            );
            deckCards = deckCards.map((c) => ({
              ...c,
              public_state: null,
              block_category: null,
              appealed: false,
            }));
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, myDecks[0]),
            });
            return;
          }

          if (proc === "decks.copyPublic") {
            const copied: MockDeck = {
              deck_id: COPIED_DECK_ID,
              language: "en-US",
              kind: "custom",
              title: "Podcast Slang",
              description: "Everyday spoken expressions",
              active: true,
              card_count: 2,
              created_at: "2026-12-01T13:00:00Z",
              visibility: "private",
              public_state: null,
              block_category: null,
              appealed: false,
            };
            myDecks = [...myDecks, copied];
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: trpcSuccess(url, copied),
            });
            return;
          }
        }

        await route.continue();
      });

      const res = await page.goto("/decks");
      assertSecurityHeaders(res);
      await expect(page.getByTestId("decks-empty")).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // 1. Create first deck
      await page.getByTestId("create-deck-button").click();
      await page.getByTestId("deck-form-title").fill("Street English");
      await page.getByTestId("deck-form-description").fill("Informal phrases");
      await page.getByTestId("deck-form-submit").click();
      await expect(
        page.getByTestId(`deck-summary-card-${DECK_ID_1}`),
      ).toBeVisible();

      // 2. Deck limit error shown clearly
      await page.getByTestId("create-deck-button").click();
      await page.getByTestId("deck-form-title").fill("Sixth deck");
      await page.getByTestId("deck-form-submit").click();
      await expect(page.getByTestId("deck-form-error")).toContainText(
        "limite de decks",
      );
      await page.keyboard.press("Escape");

      // 3. Public decks search, preview, and copy
      await page.getByTestId("decks-tab-public").click();
      await page.getByTestId("public-deck-search-input").fill("podcast");
      await page.getByTestId("public-deck-search-submit").click();
      await expect(
        page.getByTestId(`public-deck-card-${PUBLIC_DECK_ID}`),
      ).toBeVisible();
      await assertNoHorizontalOverflow(page);

      await page.getByTestId(`public-deck-view-${PUBLIC_DECK_ID}`).click();
      await expect(page.getByTestId("public-deck-preview-cards")).toContainText(
        "spot on",
      );
      await page.getByTestId("public-deck-preview-copy").click();
      await expect(
        page.getByTestId("public-deck-copied-banner"),
      ).toBeVisible();

      // 4. Open deck editor for DECK_ID_1
      await page.getByTestId("decks-tab-mine").click();
      await page.getByTestId(`deck-open-${DECK_ID_1}`).click();
      await expect(page).toHaveURL(new RegExp(`/decks/${DECK_ID_1}$`), {
        timeout: 15_000,
      });
      await expect(page.getByTestId("deck-cards-empty")).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // 5. Add card refuses submit without register and variety
      await page.getByTestId("add-card-button").click();
      await page.getByTestId("card-form-front").fill("gonna");
      await page.getByTestId("card-form-back").fill("vou");
      await page.getByTestId("card-form-example").fill("I'm gonna go now.");
      await page.getByTestId("card-form-example-back").fill("Eu vou agora.");
      await page.getByTestId("card-form-submit").click();
      await expect(page.getByTestId("card-form-error")).toContainText(
        "registro",
      );

      await page.getByTestId("card-form-register").selectOption("informal");
      await page.getByTestId("card-form-submit").click();
      await expect(page.getByTestId("card-form-error")).toContainText(
        "variedade",
      );

      await page.getByTestId("card-form-variety-preset-en-US").click();
      await page.getByTestId("card-form-submit").click();

      // AI review suggestion rendered as plain text (literal tags, no HTML element injected)
      const suggestion = page.getByTestId(
        `deck-card-suggestion-${CARD_FLAGGED_ID}`,
      );
      await expect(suggestion).toContainText("<b>Try plain text</b> instead");
      await expect(suggestion.locator("b")).toHaveCount(0);

      // "I disagree" marks disagreement
      await page.getByTestId(`deck-card-disagree-${CARD_FLAGGED_ID}`).click();
      await expect(
        page.getByTestId(`deck-card-disputed-${CARD_FLAGGED_ID}`),
      ).toBeVisible();

      // 6. Publish deck -> see listed, pending, flagged, blocked (with category), single appeal
      await page.getByTestId("publish-deck-button").click();
      await expect(page.getByTestId("deck-card-state-listed")).toBeVisible();
      await expect(page.getByTestId("deck-card-state-pending")).toBeVisible();
      await expect(page.getByTestId("deck-card-state-flagged")).toBeVisible();
      await expect(page.getByTestId("deck-card-state-blocked")).toContainText(
        "Dados pessoais",
      );
      await expect(page.getByTestId("recheck-pending-button")).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // Blocked card offers one appeal; after it, action is gone
      const cardAppealBtn = page.getByTestId(
        `deck-card-appeal-${CARD_BLOCKED_ID}`,
      );
      await expect(cardAppealBtn).toBeVisible();
      await cardAppealBtn.click();
      await expect(cardAppealBtn).toHaveCount(0);

      // APPEAL_NOT_ALLOWED on deck hides deck appeal button too
      const deckAppealBtn = page.getByTestId("appeal-deck-button");
      await expect(deckAppealBtn).toBeVisible();
      await deckAppealBtn.click();
      await expect(deckAppealBtn).toHaveCount(0);

      // Make private
      await page.getByTestId("unpublish-deck-button").click();
      await expect(page.getByTestId("deck-visibility-badge")).toContainText(
        "Privado",
      );

      // 7. Study card register badge on /feed
      await page.goto("/feed");
      await expect(page.getByTestId("card-register-tag")).toContainText(
        "Gíria",
      );
      await assertNoHorizontalOverflow(page);
    });
  }
});
