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

function assertNoReferrerSecurityHeaders(response: Response | null) {
  expect(response).not.toBeNull();
  const headers = response!.headers();

  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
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
      value: "e2e-account-session",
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

test.describe("account password and email flows", () => {
  test("redirects unauthenticated visitors from /account/security to /login with internal next", async ({
    page,
  }) => {
    await page.goto("/account/security");
    await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fsecurity$/);
  });

  for (const viewport of VIEWPORTS) {
    test(`forgot password -> reset password strips URL token and redirects to /login with notice (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      const forgotPayloads: unknown[] = [];
      const resetPayloads: unknown[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();

        if (url.includes("auth.forgotPassword")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            unknown
          >;
          forgotPayloads.push(parsedBody["0"]);
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({ sent: true }),
          });
          return;
        }

        if (url.includes("auth.resetPassword")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            { token: string; password: string }
          >;
          const item = parsedBody["0"];
          resetPayloads.push(item);

          if (item?.token === "expired-reset-token") {
            await route.fulfill({
              status: 400,
              contentType: "application/json",
              body: trpcBatchError(
                "INVALID_TOKEN",
                "BAD_REQUEST",
                400,
                "auth.resetPassword",
              ),
            });
            return;
          }

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({ reset: true }),
          });
          return;
        }

        await route.continue();
      });

      await page.goto("/login");
      await page.getByRole("link", { name: "Esqueci minha senha" }).click();
      await expect(page).toHaveURL(/\/forgot-password$/);

      const forgotResponse = await page.goto("/forgot-password");
      expect(forgotResponse?.status()).toBe(200);
      assertNoReferrerSecurityHeaders(forgotResponse);
      await assertNoHorizontalOverflow(page);

      const emailInput = page.getByLabel("E-mail", { exact: true });
      const emailFontSize = await emailInput.evaluate(
        (el) => getComputedStyle(el).fontSize,
      );
      expect(emailFontSize).toBe("16px");

      const submitForgotButton = page.getByRole("button", {
        name: "Enviar link",
      });
      const forgotBtnBox = await submitForgotButton.boundingBox();
      expect(forgotBtnBox?.height ?? 0).toBeGreaterThanOrEqual(48);

      await emailInput.fill("learner@example.com");
      await submitForgotButton.click();

      await expect(page.getByTestId("forgot-password-sent")).toBeVisible();
      await expect(page.getByTestId("forgot-password-sent")).toContainText(
        "Se existir uma conta com este e-mail",
      );
      expect(forgotPayloads).toEqual([{ email: "learner@example.com" }]);

      // Follow reset link: token must be removed from the URL immediately.
      const resetResponse = await page.goto(
        "/reset-password?token=valid-reset-token-123",
      );
      expect(resetResponse?.status()).toBe(200);
      assertNoReferrerSecurityHeaders(resetResponse);

      await expect(page).toHaveURL(/\/reset-password$/);
      expect(page.url()).not.toContain("token=");
      await assertNoHorizontalOverflow(page);

      const newPasswordInput = page.getByLabel("Nova senha", { exact: true });
      const confirmPasswordInput = page.getByLabel("Confirmar nova senha", {
        exact: true,
      });

      const newPasswordFontSize = await newPasswordInput.evaluate(
        (el) => getComputedStyle(el).fontSize,
      );
      expect(newPasswordFontSize).toBe("16px");

      // Mismatch validation before submitting valid matching passwords.
      await newPasswordInput.fill("new-secure-password-1");
      await confirmPasswordInput.fill("different-password-2");
      await page.getByRole("button", { name: "Salvar nova senha" }).click();
      await expect(page.getByText("As senhas não coincidem.")).toBeVisible();
      expect(resetPayloads).toHaveLength(0);

      await confirmPasswordInput.fill("new-secure-password-1");
      await page.getByRole("button", { name: "Salvar nova senha" }).click();

      await expect(page).toHaveURL(/\/login\?notice=password_reset$/);
      await expect(page.getByTestId("login-notice")).toContainText(
        "Senha redefinida com sucesso",
      );
      expect(resetPayloads).toEqual([
        {
          token: "valid-reset-token-123",
          password: "new-secure-password-1",
        },
      ]);

      // Expired/used reset token shows invalid link message with link to /forgot-password.
      await page.goto("/reset-password?token=expired-reset-token");
      await expect(page).toHaveURL(/\/reset-password$/);
      await page
        .getByLabel("Nova senha", { exact: true })
        .fill("another-strong-password");
      await page
        .getByLabel("Confirmar nova senha", { exact: true })
        .fill("another-strong-password");
      await page.getByRole("button", { name: "Salvar nova senha" }).click();

      await expect(page.getByTestId("reset-password-invalid")).toBeVisible();
      await expect(page.getByTestId("reset-password-invalid")).toContainText(
        "Link inválido ou expirado",
      );
      await expect(
        page.getByRole("link", { name: "Solicitar novo link" }),
      ).toHaveAttribute("href", "/forgot-password");
    });

    test(`/account/security change password and change email end-to-end (${viewport.name})`, async ({
      context,
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });
      await setSessionCookie(context);

      const changePasswordPayloads: unknown[] = [];
      const changeEmailPayloads: unknown[] = [];

      await page.route("**/api/trpc/**", async (route) => {
        const url = route.request().url();

        if (url.includes("auth.me")) {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({
              email: "learner@example.com",
              email_verified: true,
              plan: "free",
              has_password: true,
            }),
          });
          return;
        }

        if (url.includes("auth.changePassword")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            { current_password: string; new_password: string }
          >;
          const item = parsedBody["0"];
          changePasswordPayloads.push(item);

          if (item?.current_password === "wrong-current-password") {
            await route.fulfill({
              status: 403,
              contentType: "application/json",
              body: trpcBatchError(
                "WRONG_PASSWORD",
                "FORBIDDEN",
                403,
                "auth.changePassword",
              ),
            });
            return;
          }

          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({ changed: true }),
          });
          return;
        }

        if (url.includes("auth.changeEmail")) {
          const parsedBody = route.request().postDataJSON() as Record<
            string,
            { new_email: string; current_password: string }
          >;
          changeEmailPayloads.push(parsedBody["0"]);
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: trpcBatchSuccess({ sent: true }),
          });
          return;
        }

        await route.continue();
      });

      const accountResponse = await page.goto("/account/security");
      expect(accountResponse?.status()).toBe(200);
      assertNoReferrerSecurityHeaders(accountResponse);
      await assertNoHorizontalOverflow(page);

      await expect(page.getByTestId("account-summary")).toContainText(
        "learner@example.com",
      );

      const pwCard = page.getByTestId("change-password-card");
      await pwCard
        .getByLabel("Senha atual", { exact: true })
        .fill("wrong-current-password");
      await pwCard
        .getByLabel("Nova senha", { exact: true })
        .fill("updated-password-123");
      await pwCard
        .getByLabel("Confirmar nova senha", { exact: true })
        .fill("updated-password-123");
      await pwCard.getByRole("button", { name: "Atualizar senha" }).click();

      await expect(
        pwCard.getByTestId("change-password-wrong-password"),
      ).toContainText("Senha atual incorreta.");

      // Fix current password and succeed.
      await pwCard
        .getByLabel("Senha atual", { exact: true })
        .fill("real-current-password");
      await pwCard.getByRole("button", { name: "Atualizar senha" }).click();

      await expect(pwCard.getByTestId("change-password-success")).toBeVisible();
      expect(changePasswordPayloads).toEqual([
        {
          current_password: "wrong-current-password",
          new_password: "updated-password-123",
        },
        {
          current_password: "real-current-password",
          new_password: "updated-password-123",
        },
      ]);

      // Change email flow -> "check your new inbox" message.
      const emailCard = page.getByTestId("change-email-card");
      await emailCard
        .getByLabel("Novo e-mail", { exact: true })
        .fill("new-address@example.com");
      await emailCard
        .getByLabel("Senha atual", { exact: true })
        .fill("updated-password-123");
      await emailCard
        .getByRole("button", { name: "Enviar link de confirmação" })
        .click();

      await expect(emailCard.getByTestId("change-email-sent")).toContainText(
        "Verifique a caixa de entrada do novo e-mail",
      );
      expect(changeEmailPayloads).toEqual([
        {
          new_email: "new-address@example.com",
          current_password: "updated-password-123",
        },
      ]);
    });
  }

  test("shows forgot-password guidance on /account/security when has_password is false", async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setSessionCookie(context);

    await page.route("**/api/trpc/**", async (route) => {
      if (route.request().url().includes("auth.me")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({
            email: "google-user@example.com",
            email_verified: true,
            plan: "vip",
            has_password: false,
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto("/account/security");
    await expect(
      page.getByTestId("change-password-no-password"),
    ).toBeVisible();
    await expect(
      page
        .getByTestId("change-password-no-password")
        .getByRole("link", { name: "Definir senha por e-mail" }),
    ).toHaveAttribute("href", "/forgot-password");
    await assertNoHorizontalOverflow(page);
  });

  test("confirm-email-change strips URL token, redirects to /login on success, and explains INVALID_TOKEN and EMAIL_IN_USE", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });

    const confirmedTokens: string[] = [];

    await page.route("**/api/trpc/**", async (route) => {
      if (route.request().url().includes("auth.confirmEmailChange")) {
        const parsedBody = route.request().postDataJSON() as Record<
          string,
          { token: string }
        >;
        const token = parsedBody["0"]?.token ?? "";
        confirmedTokens.push(token);

        if (token === "invalid-email-tok") {
          await route.fulfill({
            status: 400,
            contentType: "application/json",
            body: trpcBatchError(
              "INVALID_TOKEN",
              "BAD_REQUEST",
              400,
              "auth.confirmEmailChange",
            ),
          });
          return;
        }

        if (token === "taken-email-tok") {
          await route.fulfill({
            status: 409,
            contentType: "application/json",
            body: trpcBatchError(
              "EMAIL_IN_USE",
              "CONFLICT",
              409,
              "auth.confirmEmailChange",
            ),
          });
          return;
        }

        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: trpcBatchSuccess({ confirmed: true }),
        });
        return;
      }
      await route.continue();
    });

    const okResponse = await page.goto(
      "/confirm-email-change?token=valid-email-tok",
    );
    expect(okResponse?.status()).toBe(200);
    assertNoReferrerSecurityHeaders(okResponse);

    await expect(page).toHaveURL(/\/login\?notice=email_changed$/);
    await expect(page.getByTestId("login-notice")).toContainText(
      "E-mail atualizado com sucesso",
    );

    await page.goto("/confirm-email-change?token=invalid-email-tok");
    await expect(page).toHaveURL(/\/confirm-email-change$/);
    await expect(page.getByTestId("confirm-email-invalid")).toContainText(
      "Link inválido ou expirado",
    );

    await page.goto("/confirm-email-change?token=taken-email-tok");
    await expect(page).toHaveURL(/\/confirm-email-change$/);
    await expect(page.getByTestId("confirm-email-in-use")).toContainText(
      "E-mail já em uso",
    );

    expect(confirmedTokens).toEqual([
      "valid-email-tok",
      "invalid-email-tok",
      "taken-email-tok",
    ]);
  });
});
