import { describe, expect, it } from "vitest";
import { resolveSafeNextPath } from "./safe-redirect";

describe("resolveSafeNextPath", () => {
  it("allows internal paths starting with a single slash", () => {
    expect(resolveSafeNextPath("/feed")).toBe("/feed");
    expect(resolveSafeNextPath("/review")).toBe("/review");
    expect(resolveSafeNextPath("/feed?tab=today")).toBe("/feed?tab=today");
  });

  it("falls back to / for external, protocol-relative, or malformed paths", () => {
    expect(resolveSafeNextPath(undefined)).toBe("/");
    expect(resolveSafeNextPath("")).toBe("/");
    expect(resolveSafeNextPath("//evil.example/feed")).toBe("/");
    expect(resolveSafeNextPath("https://evil.example/feed")).toBe("/");
    expect(resolveSafeNextPath("/\\evil.example")).toBe("/");
    expect(resolveSafeNextPath("feed")).toBe("/");
  });
});
