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

const ATTEMPT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CARD_1 = "11111111-1111-4111-8111-111111111111";
const CARD_2 = "22222222-2222-4222-8222-222222222222";

const SAMPLE_QUESTIONS = [
  {
    question_id: 0,
    kind: "meaning",
    prompt: "Good morning",
    options: ["Boa noite", "Bom dia", "Obrigado", "Por favor"],
  },
  {
    question_id: 1,
    kind: "reverse",
    prompt: "Obrigado",
    options: ["Sorry", "Hello", "Thank you", "Goodbye"],
  },
  {
    question_id: 2,
    kind: "cloze",
    prompt: "I usually drink ____ in the morning.",
    options: ["coffee", "train", "window", "ticket"],
  },
];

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
      value: "e2e-exam-session",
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

test.describe("level exam screen and result", () => {
  test("redirects unauthenticated visitors from /exam to /login with internal next", async ({
    page,
  }) => {
    await page.goto("/exam");
    await expect(page).toHaveURL(/\/login\?next=%2Fexam$/);
  });

  for (const viewport of VIEWPORTS) {
    test(`full level exam flow from ready status to pass result (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      const submittedPayloads: unknown[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        if (url.includes("exams.status")) {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              level: "A1",
              next_level: "A2",
              unlocked: true,
              cards_total: 20,
              cards_reviewed: 20,
              retry_at: null,
              open_attempt_id: null,
            }),
          });
          return;
        }

        if (url.includes("exams.start")) {
          const expiresAt = new Date(Date.now() + 25 * 60 * 1000).toISOString();
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              exam_attempt_id: ATTEMPT_ID,
              level: "A1",
              expires_at: expiresAt,
              questions: SAMPLE_QUESTIONS,
            }),
          });
          return;
        }

        if (url.includes("exams.submit")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            unknown
          >;
          submittedPayloads.push(parsedBody["0"]);

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              score_percent: 100,
              passed: true,
              level: "A2",
              cards_to_review: [],
              retry_at: null,
            }),
          });
          return;
        }

        await route.continue();
      });

      const response = await page.goto("/exam");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      await expect(page.getByTestId("exam-status-ready")).toBeVisible();
      await assertNoHorizontalOverflow(page);

      // Start the exam
      await page.getByTestId("exam-start-button").click();
      await expect(page.getByTestId("exam-runner")).toBeVisible();
      await expect(page.getByTestId("exam-countdown")).toBeVisible();
      await expect(page.getByTestId("exam-question-counter")).toHaveText(
        "1 / 3",
      );
      await expect(page.getByTestId("exam-question-prompt")).toHaveText(
        "Good morning",
      );
      await assertNoHorizontalOverflow(page);

      // Answer Q1 only and click submit -> confirmation dialog must appear
      await page.getByTestId("exam-option-1").click();
      await expect(page.getByTestId("exam-option-1")).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await page.getByTestId("exam-submit-button").click();
      await expect(page.getByTestId("exam-confirm-dialog")).toBeVisible();
      await expect(page.getByTestId("exam-confirm-dialog")).toContainText(
        "2 questões sem resposta",
      );
      expect(submittedPayloads).toHaveLength(0);

      // Go back and answer remaining questions
      await page.getByTestId("exam-confirm-cancel").click();
      await expect(page.getByTestId("exam-confirm-dialog")).toBeHidden();

      await page.getByTestId("exam-next-button").click();
      await expect(page.getByTestId("exam-question-counter")).toHaveText(
        "2 / 3",
      );
      await expect(page.getByTestId("exam-question-prompt")).toHaveText(
        "Obrigado",
      );
      await page.getByTestId("exam-option-2").click();

      await page.getByTestId("exam-next-button").click();
      await expect(page.getByTestId("exam-question-counter")).toHaveText(
        "3 / 3",
      );
      await expect(page.getByTestId("exam-question-prompt")).toContainText(
        "____",
      );
      await page.getByTestId("exam-option-0").click();

      // Submit when all questions are answered submits directly without confirm
      await page.getByTestId("exam-submit-button").click();

      await expect(page.getByTestId("exam-result")).toBeVisible();
      await expect(page.getByTestId("exam-result")).toHaveAttribute(
        "data-passed",
        "true",
      );
      await expect(page.getByTestId("exam-result-score")).toHaveText("100%");
      await expect(page.getByTestId("exam-result-level")).toContainText("A2");
      await assertNoHorizontalOverflow(page);

      // Verify payload contains ONLY exam_attempt_id and chosen option indexes (never a score)
      expect(submittedPayloads).toEqual([
        {
          exam_attempt_id: ATTEMPT_ID,
          answers: [
            { question_id: 0, option: 1 },
            { question_id: 1, option: 2 },
            { question_id: 2, option: 0 },
          ],
        },
      ]);
    });
  }

  test("renders locked, cooldown, and final-level-done status states cleanly", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let mode: "locked" | "cooldown" | "completed" = "locked";

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      if (url.includes("exams.status")) {
        if (mode === "locked") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              level: "A1",
              next_level: "A2",
              unlocked: false,
              cards_total: 20,
              cards_reviewed: 11,
              retry_at: null,
              open_attempt_id: null,
            }),
          });
          return;
        }
        if (mode === "cooldown") {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              level: "A1",
              next_level: "A2",
              unlocked: true,
              cards_total: 20,
              cards_reviewed: 20,
              retry_at: "2026-12-02T03:00:00Z",
              open_attempt_id: null,
            }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            level: "C2",
            next_level: null,
            unlocked: false,
            cards_total: 50,
            cards_reviewed: 50,
            retry_at: null,
            open_attempt_id: null,
          }),
        });
        return;
      }

      await route.continue();
    });

    // Locked
    await page.goto("/exam");
    await expect(page.getByTestId("exam-status-locked")).toBeVisible();
    await expect(page.getByTestId("exam-locked-progress")).toHaveText(
      "11 / 20",
    );
    await expect(page.getByTestId("exam-locked-review-link")).toHaveAttribute(
      "href",
      "/review",
    );
    await assertNoHorizontalOverflow(page);

    // Cooldown
    mode = "cooldown";
    await page.reload();
    await expect(page.getByTestId("exam-status-cooldown")).toBeVisible();
    await expect(page.getByTestId("exam-cooldown-retry-at")).toBeVisible();
    await expect(page.getByTestId("exam-cooldown-retry-at")).toHaveAttribute(
      "datetime",
      "2026-12-02T03:00:00Z",
    );
    await expect(page.getByTestId("exam-start-button")).toHaveCount(0);
    await assertNoHorizontalOverflow(page);

    // Final level completed
    mode = "completed";
    await page.reload();
    await expect(page.getByTestId("exam-status-completed")).toBeVisible();
    await expect(page.getByTestId("exam-status-completed")).toContainText("C2");
    await assertNoHorizontalOverflow(page);
  });

  test("confirms unanswered submit and renders fail result with cards to review and retry_at", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    const submittedPayloads: unknown[] = [];

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      if (url.includes("exams.status")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            level: "A1",
            next_level: "A2",
            unlocked: true,
            cards_total: 20,
            cards_reviewed: 20,
            retry_at: null,
            open_attempt_id: ATTEMPT_ID,
          }),
        });
        return;
      }

      if (url.includes("exams.start")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            exam_attempt_id: ATTEMPT_ID,
            level: "A1",
            expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
            questions: SAMPLE_QUESTIONS,
          }),
        });
        return;
      }

      if (url.includes("exams.submit")) {
        const parsedBody = route.request().postDataJSON() as Record<
          string,
          unknown
        >;
        submittedPayloads.push(parsedBody["0"]);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            score_percent: 33.33,
            passed: false,
            level: "A1",
            cards_to_review: [
              { card_id: CARD_1, front: "Thank you" },
              { card_id: CARD_2, front: "coffee" },
            ],
            retry_at: "2026-12-02T03:00:00Z",
          }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/exam");
    await page.getByTestId("exam-start-button").click();

    await page.getByTestId("exam-option-1").click();
    await page.getByTestId("exam-submit-button").click();
    await expect(page.getByTestId("exam-confirm-dialog")).toBeVisible();
    await page.getByTestId("exam-confirm-submit").click();

    await expect(page.getByTestId("exam-result")).toBeVisible();
    await expect(page.getByTestId("exam-result")).toHaveAttribute(
      "data-passed",
      "false",
    );
    await expect(page.getByTestId("exam-result-score")).toContainText("33,33%");
    await expect(page.getByTestId("exam-result-retry-at")).toHaveAttribute(
      "datetime",
      "2026-12-02T03:00:00Z",
    );
    await expect(page.getByTestId("exam-review-card-item")).toHaveText([
      "Thank you",
      "coffee",
    ]);
    expect(submittedPayloads).toEqual([
      {
        exam_attempt_id: ATTEMPT_ID,
        answers: [{ question_id: 0, option: 1 }],
      },
    ]);
  });

  test("warns and blocks submission once the attempt deadline passes", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let submitCount = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      if (url.includes("exams.status")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            level: "A1",
            next_level: "A2",
            unlocked: true,
            cards_total: 20,
            cards_reviewed: 20,
            retry_at: null,
            open_attempt_id: null,
          }),
        });
        return;
      }

      if (url.includes("exams.start")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            exam_attempt_id: ATTEMPT_ID,
            level: "A1",
            expires_at: new Date(Date.now() + 1_200).toISOString(),
            questions: SAMPLE_QUESTIONS,
          }),
        });
        return;
      }

      if (url.includes("exams.submit")) {
        submitCount += 1;
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: trpcBatchError("EXAM_EXPIRED", "CONFLICT", 409, "exams.submit"),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/exam");
    await page.getByTestId("exam-start-button").click();
    await expect(page.getByTestId("exam-runner")).toBeVisible();

    await expect(page.getByTestId("exam-expired-banner")).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByTestId("exam-countdown")).toContainText("00:00");
    await expect(page.getByTestId("exam-submit-button")).toBeDisabled();
    await expect(page.getByTestId("exam-option-0")).toBeDisabled();
    expect(submitCount).toBe(0);
  });

  test("renders error state and allows retry on /exam when API is unavailable", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    let attempts = 0;

    await page.route("**/api/trpc/**", async (route) => {
      const url = route.request().url();
      if (url.includes("exams.status")) {
        attempts += 1;
        if (attempts === 1) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: trpcBatchError(
              "TEMPORARILY_UNAVAILABLE",
              "SERVICE_UNAVAILABLE",
              503,
              "exams.status",
            ),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            level: "A1",
            next_level: "A2",
            unlocked: true,
            cards_total: 20,
            cards_reviewed: 20,
            retry_at: null,
            open_attempt_id: null,
          }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/exam");
    await expect(page.getByTestId("exam-status-error")).toBeVisible();
    await page
      .getByTestId("exam-status-error")
      .getByRole("button", { name: "Tentar novamente" })
      .click();
    await expect(page.getByTestId("exam-status-ready")).toBeVisible();
  });
});
