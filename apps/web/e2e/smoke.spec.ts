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

test.describe("smoke", () => {
  for (const viewport of VIEWPORTS) {
    test(`home renders with security headers (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      const response = await page.goto("/");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByTestId("health-overall")).toBeVisible();
      await expect(page.getByTestId("health-database")).toBeVisible();
      await expect(page.getByTestId("health-redis")).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });

    test(`/design renders with security headers (${viewport.name})`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      const response = await page.goto("/design");
      expect(response?.status()).toBe(200);
      assertSecurityHeaders(response);

      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      // Verify theme toggle works
      await page.getByRole("button", { name: "Tema escuro" }).click();
      await expect(page.locator("html")).toHaveClass(/\bdark\b/);

      await page.getByRole("button", { name: "Tema claro" }).click();
      await expect(page.locator("html")).toHaveClass(/\blight\b/);

      // Verify dialog opens and closes
      await page
        .getByRole("button", { name: "Abrir diálogo de exemplo" })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.getByRole("button", { name: "Voltar" }).click();
      await expect(page.getByRole("dialog")).toBeHidden();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    });
  }
});
