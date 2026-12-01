import { describe, expect, it } from "vitest";
import {
  buildClearGoogleStateCookieOptions,
  buildClearSessionCookieOptions,
  buildGoogleStateCookieOptions,
  buildSessionCookieOptions,
  constantTimeEqual,
  GOOGLE_STATE_COOKIE_MAX_AGE_SECONDS,
  GOOGLE_STATE_COOKIE_NAME,
  GOOGLE_STATE_COOKIE_PATH,
  serializeCookie,
  SESSION_COOKIE_NAME,
} from "./auth-cookies";

describe("auth cookies", () => {
  it("builds session cookie options with HttpOnly, SameSite=Lax, Path=/, expires and Secure in prod", () => {
    const expiresAt = new Date("2026-12-30T12:00:00.000Z");

    expect(buildSessionCookieOptions(expiresAt, { isProduction: true })).toEqual(
      {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
        expires: expiresAt,
      },
    );

    expect(
      buildSessionCookieOptions(expiresAt, { isProduction: false }),
    ).toEqual({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
      expires: expiresAt,
    });
  });

  it("builds clear session cookie options that expire immediately", () => {
    const opts = buildClearSessionCookieOptions({ isProduction: true });
    expect(opts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      expires: new Date(0),
      maxAge: 0,
    });
  });

  it("builds 10-minute Google state cookie options and matching clear options", () => {
    const setOpts = buildGoogleStateCookieOptions({ isProduction: true });
    expect(setOpts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: GOOGLE_STATE_COOKIE_PATH,
      maxAge: GOOGLE_STATE_COOKIE_MAX_AGE_SECONDS,
    });
    expect(setOpts.maxAge).toBe(600);

    const clearOpts = buildClearGoogleStateCookieOptions({
      isProduction: true,
    });
    expect(clearOpts.path).toBe(setOpts.path);
    expect(clearOpts.maxAge).toBe(0);
    expect(clearOpts.expires).toEqual(new Date(0));
  });

  it("serializes Set-Cookie headers with all security attributes", () => {
    const expiresAt = new Date("2026-12-30T12:00:00.000Z");
    const prodHeader = serializeCookie(
      SESSION_COOKIE_NAME,
      "opaque-token+123",
      buildSessionCookieOptions(expiresAt, { isProduction: true }),
    );

    expect(prodHeader).toContain("cardfeed_session=opaque-token%2B123");
    expect(prodHeader).toContain("Path=/");
    expect(prodHeader).toContain("HttpOnly");
    expect(prodHeader).toContain("Secure");
    expect(prodHeader).toContain("SameSite=Lax");
    expect(prodHeader).toContain("Expires=Wed, 30 Dec 2026 12:00:00 GMT");

    const devHeader = serializeCookie(
      GOOGLE_STATE_COOKIE_NAME,
      "state-abc",
      buildGoogleStateCookieOptions({ isProduction: false }),
    );
    expect(devHeader).toContain("cardfeed_google_state=state-abc");
    expect(devHeader).toContain("Max-Age=600");
    expect(devHeader).toContain("HttpOnly");
    expect(devHeader).toContain("SameSite=Lax");
    expect(devHeader).not.toContain("Secure");
  });

  it("compares state values in constant time", () => {
    expect(constantTimeEqual("abc-123", "abc-123")).toBe(true);
    expect(constantTimeEqual("abc-123", "abc-124")).toBe(false);
    expect(constantTimeEqual("short", "much-longer-value")).toBe(false);
    expect(constantTimeEqual("", "")).toBe(false);
    expect(constantTimeEqual("abc", "")).toBe(false);
  });
});
