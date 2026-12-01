import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "./route";

describe("Google callback redirect", () => {
  const originalSiteUrl = process.env.SITE_URL;

  afterEach(() => {
    if (originalSiteUrl === undefined) delete process.env.SITE_URL;
    else process.env.SITE_URL = originalSiteUrl;
  });

  it("never builds the redirect from the Host header", async () => {
    delete process.env.SITE_URL;
    const request = new NextRequest(
      "http://evil.example/auth/google/callback?code=abc&state=forged",
    );

    const response = await GET(request);

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login?error=invalid_state");
  });
});
