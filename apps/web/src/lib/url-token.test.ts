import { describe, expect, it } from "vitest";
import { buildUrlWithoutToken, readQueryToken } from "./url-token";

describe("url-token helpers", () => {
  it("extracts and trims query tokens", () => {
    expect(readQueryToken("?token=abc-123")).toBe("abc-123");
    expect(readQueryToken("?foo=1&token=%20tok-xyz%20")).toBe("tok-xyz");
    expect(readQueryToken("?token=   ")).toBeNull();
    expect(readQueryToken("")).toBeNull();
  });

  it("removes only the token query parameter while keeping other params and hash", () => {
    expect(
      buildUrlWithoutToken("/reset-password", "?token=secret-123", ""),
    ).toBe("/reset-password");
    expect(
      buildUrlWithoutToken(
        "/confirm-email-change",
        "?foo=bar&token=secret-123&baz=1",
        "#top",
      ),
    ).toBe("/confirm-email-change?foo=bar&baz=1#top");
    expect(buildUrlWithoutToken("/reset-password", "", "")).toBeNull();
  });
});
