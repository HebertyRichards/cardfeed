import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const SAMPLE_TODAY_QUEUE = {
  date: "2026-12-01",
  level: "A1",
  new_limit: 5,
  released_today: 2,
  new: [
    {
      card_id: "11111111-1111-4111-8111-111111111111",
      source: "official",
      level: "A1",
      front: "coffee",
      back: "café",
      example: "I usually get a coffee to go before work.",
      example_back: "Eu geralmente pego um café para viagem antes do trabalho.",
      usage_note: null,
    },
  ],
  reviews: [
    {
      card_id: "33333333-3333-4333-8333-333333333333",
      source: "official",
      level: "A1",
      front: "morning",
      back: "manhã",
      example: "Good morning, everyone!",
      example_back: "Bom dia, pessoal!",
      usage_note: null,
    },
  ],
  reviews_total: 1,
  next_review_at: null,
};

const SAMPLE_USAGE = {
  chat: { used: 1, limit: 20, resets_at: "2026-12-02T03:00:00Z" },
  words: { used: 0, limit: 3, resets_at: "2026-12-02T03:00:00Z" },
};

const LOCALE_EXPECTATIONS = {
  "pt-BR": {
    homeHeading: "Aprenda idiomas no ritmo do seu feed",
    loginHeading: "Entrar na sua conta",
    signupHeading: "Crie sua conta",
    verifyHeading: "Confirmação de e-mail",
    feedHeading: "Cards de hoje",
    reviewReveal: "Toque para revelar a tradução",
    designHeading: "Identidade e primitivas de interface",
    notFoundHeading: "Página não encontrada",
  },
  en: {
    homeHeading: "Learn languages at the pace of your feed",
    loginHeading: "Sign in to your account",
    signupHeading: "Create your account",
    verifyHeading: "Email verification",
    feedHeading: "Today's cards",
    reviewReveal: "Tap to reveal translation",
    designHeading: "Visual identity and UI primitives",
    notFoundHeading: "Page not found",
  },
  es: {
    homeHeading: "Aprende idiomas al ritmo de tu feed",
    loginHeading: "Inicia sesión en tu cuenta",
    signupHeading: "Crea tu cuenta",
    verifyHeading: "Confirmación de correo electrónico",
    feedHeading: "Cards de hoy",
    reviewReveal: "Toca para revelar la traducción",
    designHeading: "Identidad y primitivas de interfaz",
    notFoundHeading: "Página no encontrada",
  },
} as const;

type SupportedLocale = keyof typeof LOCALE_EXPECTATIONS;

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
      value: "e2e-i18n-session",
      url: "http://127.0.0.1:3100",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

async function setLocaleCookie(
  context: BrowserContext,
  value: string,
) {
  await context.addCookies([
    {
      name: "NEXT_LOCALE",
      value,
      url: "http://127.0.0.1:3100",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

test.describe("i18n with next-intl (pt-BR, en, es)", () => {
  for (const viewport of [
    { name: "mobile-360", width: 360, height: 800 },
    { name: "desktop", width: 1280, height: 800 },
  ] as const) {
    test(`switches locales via language switcher and updates <html lang> (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      await page.goto("/login");
      await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        LOCALE_EXPECTATIONS["pt-BR"].loginHeading,
      );
      await assertNoHorizontalOverflow(page);

      await page.getByTestId("locale-option-en").click();
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        LOCALE_EXPECTATIONS.en.loginHeading,
      );
      await assertNoHorizontalOverflow(page);

      await page.getByTestId("locale-option-es").click();
      await expect(page.locator("html")).toHaveAttribute("lang", "es");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        LOCALE_EXPECTATIONS.es.loginHeading,
      );
      await assertNoHorizontalOverflow(page);

      const cookies = await context.cookies();
      const localeCookie = cookies.find((c) => c.name === "NEXT_LOCALE");
      expect(localeCookie?.value).toBe("es");
      expect(localeCookie?.httpOnly).toBe(true);
      expect(localeCookie?.sameSite).toBe("Lax");

      await page.getByTestId("locale-option-pt-BR").click();
      await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        LOCALE_EXPECTATIONS["pt-BR"].loginHeading,
      );
    });
  }

  test("resolves locale from Accept-Language and ignores invalid NEXT_LOCALE cookie", async ({
    browser,
  }) => {
    const esContext = await browser.newContext({
      locale: "es-MX",
      viewport: { width: 360, height: 800 },
    });
    const esPage = await esContext.newPage();
    await esPage.goto("/login");
    await expect(esPage.locator("html")).toHaveAttribute("lang", "es");
    await expect(esPage.getByRole("heading", { level: 1 })).toHaveText(
      LOCALE_EXPECTATIONS.es.loginHeading,
    );

    await setLocaleCookie(esContext, "fr-FR");
    await esPage.reload();
    await expect(esPage.locator("html")).toHaveAttribute("lang", "es");
    await esContext.close();

    const fallbackContext = await browser.newContext({
      locale: "fr-FR",
      viewport: { width: 360, height: 800 },
    });
    const fallbackPage = await fallbackContext.newPage();
    await fallbackPage.goto("/login");
    await expect(fallbackPage.locator("html")).toHaveAttribute("lang", "pt-BR");
    await fallbackContext.close();
  });

  for (const locale of ["pt-BR", "en", "es"] as const satisfies readonly SupportedLocale[]) {
    test(`every screen renders cleanly in ${locale} at 360px and keeps study language en-US`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await setLocaleCookie(context, locale);

      const expected = LOCALE_EXPECTATIONS[locale];

      // Public pages
      await page.goto("/");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.homeHeading,
      );
      await assertNoHorizontalOverflow(page);

      await page.goto("/login");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.loginHeading,
      );
      await assertNoHorizontalOverflow(page);

      await page.goto("/signup");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.signupHeading,
      );
      await assertNoHorizontalOverflow(page);

      await page.goto("/verify-email");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.verifyHeading,
      );
      await assertNoHorizontalOverflow(page);

      await page.goto("/design");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.designHeading,
      );
      await assertNoHorizontalOverflow(page);

      const notFoundResponse = await page.goto("/route-that-does-not-exist");
      expect(notFoundResponse?.status()).toBe(404);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.notFoundHeading,
      );
      await assertNoHorizontalOverflow(page);

      // Authenticated study pages: UI locale must not alter SRS study language (en-US).
      await setSessionCookie(context);
      const requestedStudyUrls: string[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();
        const pathname = new URL(url).pathname;
        const prefix = "/api/trpc/";
        const idx = pathname.indexOf(prefix);
        const procedures =
          idx === -1
            ? []
            : pathname.slice(idx + prefix.length).split(",").filter(Boolean);

        if (
          procedures.length > 0 &&
          procedures.every(
            (p) => p === "srs.today" || p === "feed.usage" || p === "quota.audio",
          )
        ) {
          if (procedures.includes("srs.today")) {
            requestedStudyUrls.push(decodeURIComponent(url));
          }
          const items = procedures.map((proc) => ({
            result: {
              data:
                proc === "srs.today"
                  ? SAMPLE_TODAY_QUEUE
                  : proc === "quota.audio"
                    ? {
                        period: "day",
                        used: 2,
                        limit: 10,
                        resets_at: "2026-12-02T03:00:00Z",
                        promo_credits: 0,
                        promo_expires_at: null,
                      }
                    : SAMPLE_USAGE,
            },
          }));
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(items),
          });
          return;
        }
        await route.continue();
      });

      await page.goto("/feed");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        expected.feedHeading,
      );
      await expect(page.getByTestId("daily-progress-date")).toBeVisible();
      await assertNoHorizontalOverflow(page);

      await page.goto("/review");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.getByTestId("story-reveal-button")).toContainText(
        expected.reviewReveal,
      );
      await assertNoHorizontalOverflow(page);

      expect(requestedStudyUrls.length).toBeGreaterThanOrEqual(2);
      for (const reqUrl of requestedStudyUrls) {
        expect(reqUrl).toContain('"language":"en-US"');
      }
    });
  }
});
