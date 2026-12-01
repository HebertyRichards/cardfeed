import { afterEach, describe, expect, it } from "vitest";
import { verifyOrigin, verifyRequestOrigin } from "./csrf";

describe("CSRF Origin verification", () => {
  const originalSiteUrl = process.env.SITE_URL;

  afterEach(() => {
    if (originalSiteUrl === undefined) {
      delete process.env.SITE_URL;
    } else {
      process.env.SITE_URL = originalSiteUrl;
    }
  });

  it("accepts an Origin matching SITE_URL", () => {
    process.env.SITE_URL = "https://cardfeed.example/some/ignored/path";
    const headers = new Headers({ origin: "https://cardfeed.example" });

    expect(verifyRequestOrigin(headers)).toEqual({ ok: true });
  });

  it("rejects when SITE_URL is missing even if Host or X-Forwarded-Host match Origin", () => {
    delete process.env.SITE_URL;
    const headers = new Headers({
      origin: "https://cardfeed.example",
      host: "cardfeed.example",
      "x-forwarded-host": "cardfeed.example",
    });

    expect(verifyRequestOrigin(headers)).toEqual({
      ok: false,
      reason: "missing_site_url",
    });
  });

  it("rejects when Origin header is missing", () => {
    process.env.SITE_URL = "https://cardfeed.example";
    const headers = new Headers({
      host: "cardfeed.example",
      referer: "https://cardfeed.example/login",
    });

    expect(verifyRequestOrigin(headers)).toEqual({
      ok: false,
      reason: "missing_origin",
    });
  });

  it("rejects a foreign Origin even when Host or X-Forwarded-Host are spoofed", () => {
    process.env.SITE_URL = "https://cardfeed.example";
    const headers = new Headers({
      origin: "https://evil.example",
      host: "evil.example",
      "x-forwarded-host": "evil.example",
    });

    expect(verifyRequestOrigin(headers)).toEqual({
      ok: false,
      reason: "origin_mismatch",
    });
  });

  it("rejects null, scheme-mismatched, port-mismatched, and path-bearing Origin values", () => {
    const site = "https://cardfeed.example";

    expect(verifyOrigin("null", site)).toEqual({
      ok: false,
      reason: "origin_mismatch",
    });
    expect(verifyOrigin("http://cardfeed.example", site)).toEqual({
      ok: false,
      reason: "origin_mismatch",
    });
    expect(verifyOrigin("https://cardfeed.example:8443", site)).toEqual({
      ok: false,
      reason: "origin_mismatch",
    });
    expect(verifyOrigin("https://cardfeed.example/login", site)).toEqual({
      ok: false,
      reason: "origin_mismatch",
    });
  });
});
