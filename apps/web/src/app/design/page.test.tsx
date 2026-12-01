import { afterEach, describe, expect, it, vi } from "vitest";

const notFoundMock = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => notFoundMock(),
}));

import DesignPage from "./page";

describe("/design dev-only gate", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    vi.stubEnv("NODE_ENV", originalNodeEnv ?? "test");
    notFoundMock.mockClear();
  });

  it("calls notFound() in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => DesignPage()).toThrow("NEXT_NOT_FOUND");
    expect(notFoundMock).toHaveBeenCalledTimes(1);
  });

  it("renders in non-production environments", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(DesignPage()).toBeTruthy();
    expect(notFoundMock).not.toHaveBeenCalled();
  });
});
