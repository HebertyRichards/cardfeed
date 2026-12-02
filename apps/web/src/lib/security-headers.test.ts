import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { proxy } from "../proxy";
import { buildContentSecurityPolicy, generateNonce } from "./csp";

describe("next.config security headers", () => {
  it("disables X-Powered-By", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("sets required security headers on all routes", async () => {
    expect(nextConfig.headers).toBeDefined();
    const rules = await nextConfig.headers!();
    const globalRule = rules.find((rule) => rule.source === "/(.*)");
    expect(globalRule).toBeDefined();

    const byKey = new Map(globalRule!.headers.map((h) => [h.key, h.value]));

    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("Strict-Transport-Security")).toContain("max-age=");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("sets Referrer-Policy: no-referrer on account and token-bearing routes", async () => {
    const rules = await nextConfig.headers!();
    for (const path of [
      "/forgot-password",
      "/reset-password",
      "/confirm-email-change",
      "/account",
      "/account/security",
    ]) {
      const rule = rules.find((entry) => entry.source === path);
      expect(rule, `Missing header rule for ${path}`).toBeDefined();
      const referrer = rule!.headers.find((h) => h.key === "Referrer-Policy");
      expect(referrer?.value).toBe("no-referrer");
    }
  });
});

describe("nonce CSP and proxy", () => {
  it("generates unique nonces", () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(16);
  });

  it("builds strict production CSP without unsafe-inline or unsafe-eval scripts", () => {
    const nonce = "test-nonce-value";
    const csp = buildContentSecurityPolicy(nonce, { isDev: false });
    const directives = new Map(
      csp.split("; ").map((part) => {
        const [name, ...rest] = part.split(" ");
        return [name!, rest.join(" ")];
      }),
    );

    const scriptSrc = directives.get("script-src") ?? "";
    expect(scriptSrc).toContain(`'nonce-${nonce}'`);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");

    expect(directives.get("frame-ancestors")).toBe("'none'");
    expect(directives.get("object-src")).toBe("'none'");
    expect(directives.has("upgrade-insecure-requests")).toBe(true);
  });

  it("allows unsafe-eval only in development", () => {
    const csp = buildContentSecurityPolicy("dev-nonce", { isDev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("allows AUDIO_ORIGIN in media-src only for http localhost/127.0.0.1 outside production", () => {
    const devIp = buildContentSecurityPolicy("dev-nonce", {
      isDev: true,
      audioOrigin: "http://127.0.0.1:8333",
    });
    expect(devIp).toContain("media-src 'self' https: blob: http://127.0.0.1:8333");

    const devLocalhost = buildContentSecurityPolicy("dev-nonce", {
      isDev: true,
      audioOrigin: "http://localhost:8333",
    });
    expect(devLocalhost).toContain(
      "media-src 'self' https: blob: http://localhost:8333",
    );

    const prod = buildContentSecurityPolicy("prod-nonce", {
      isDev: false,
      audioOrigin: "http://127.0.0.1:8333",
    });
    expect(prod).toContain("media-src 'self' https: blob:;");
    expect(prod).not.toContain("127.0.0.1");

    for (const invalid of [
      "http://evil.example:8333",
      "http://localhost.evil.example:8333",
      "http://192.168.1.5:8333",
      "https://127.0.0.1:8333",
      "http://127.0.0.1:8333/bucket",
      "http://127.0.0.1:8333; script-src 'unsafe-inline'",
      "http://user:pass@127.0.0.1:8333",
      "not-a-url",
    ]) {
      const csp = buildContentSecurityPolicy("dev-nonce", {
        isDev: true,
        audioOrigin: invalid,
      });
      expect(csp, `must reject ${invalid}`).toContain(
        "media-src 'self' https: blob:;",
      );
    }
  });

  it("attaches per-request nonce CSP in proxy", () => {
    const request = new NextRequest("http://localhost:3000/");
    const response = proxy(request);
    const csp = response.headers.get("Content-Security-Policy") ?? "";

    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
  });
});
