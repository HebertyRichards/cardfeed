import { expect, test, type Response } from "@playwright/test";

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

test.describe("auth screens and CSRF protection", () => {
  for (const viewport of VIEWPORTS) {
    test(`/login renders and shows client validation (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      const response = await page.goto("/login");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Continuar com Google" }),
      ).toBeVisible();

      await page.getByLabel("E-mail", { exact: true }).fill("not-an-email");
      await page.getByLabel("Senha", { exact: true }).fill("short");
      await page.getByRole("button", { name: "Entrar" }).click();

      await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
      await expect(
        page.getByText("A senha deve ter pelo menos 10 caracteres."),
      ).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });

    test(`/signup renders and shows client validation (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      const response = await page.goto("/signup");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Continuar com Google" }),
      ).toBeVisible();

      await page.getByLabel("E-mail", { exact: true }).fill("invalid");
      await page.getByLabel("Senha", { exact: true }).fill("123456789");
      await page.getByRole("button", { name: "Criar conta" }).click();

      await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
      await expect(
        page.getByText("A senha deve ter pelo menos 10 caracteres."),
      ).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });

    test(`/verify-email renders cleanly (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      const response = await page.goto("/verify-email");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(
        page.getByText("Link de confirmação ausente ou incompleto."),
      ).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });
  }

  test("rejects POST to /api/trpc with a foreign or missing Origin", async ({
    request,
  }) => {
    const foreignResponse = await request.post("/api/trpc/auth.login", {
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      data: {
        email: "user@example.com",
        password: "password-1234",
      },
    });
    expect(foreignResponse.status()).toBe(403);

    const missingOriginResponse = await request.post("/api/trpc/auth.login", {
      headers: {
        "Content-Type": "application/json",
      },
      data: {
        email: "user@example.com",
        password: "password-1234",
      },
    });
    expect(missingOriginResponse.status()).toBe(403);
  });

  // The API is down in e2e, so the session cookie cannot be confirmed: it must be treated as stale.
  test("shows /login and /signup when the session cookie is stale instead of bouncing to /", async ({
    context,
    page,
  }) => {
    await context.addCookies([
      {
        name: "cardfeed_session",
        value: "e2e-dummy-session",
        url: "http://127.0.0.1:3100",
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    await page.goto("/login?next=/feed");
    await expect(page).toHaveURL(/\/login\?next=%2Ffeed$|\/login\?next=\/feed$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Entrar na sua conta",
    );

    await page.goto("/signup");
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Crie sua conta",
    );
  });
});
