import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";

const NOT_FOUND_ERROR = new Error("NEXT_NOT_FOUND");
const mockNotFound = vi.fn(() => {
  throw NOT_FOUND_ERROR;
});
const mockCookiesGet = vi.fn();
const mockHeaders = vi.fn();

vi.mock("next/navigation", () => ({
  notFound: () => mockNotFound(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => mockCookiesGet(name),
  })),
  headers: vi.fn(async () => mockHeaders()),
}));

import { requireAdminOnServer } from "./admin-server";

describe("requireAdminOnServer", () => {
  const originalApiUrl = process.env.API_URL;

  beforeEach(() => {
    process.env.API_URL = "http://127.0.0.1:8000";
    mockNotFound.mockClear();
    mockCookiesGet.mockReset();
    mockHeaders.mockReset();
    mockHeaders.mockReturnValue(new Headers());
  });

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.API_URL;
    } else {
      process.env.API_URL = originalApiUrl;
    }
    vi.restoreAllMocks();
  });

  it("calls notFound() without calling FastAPI when no session cookie exists", async () => {
    mockCookiesGet.mockReturnValue(undefined);
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(requireAdminOnServer()).rejects.toThrow(NOT_FOUND_ERROR);
    expect(mockNotFound).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("calls notFound() when /auth/me returns role 'user'", async () => {
    mockCookiesGet.mockImplementation((name: string) =>
      name === SESSION_COOKIE_NAME ? { value: "user-session" } : undefined,
    );
    mockHeaders.mockReturnValue(
      new Headers({ cookie: `${SESSION_COOKIE_NAME}=user-session` }),
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          email: "learner@example.com",
          email_verified: true,
          role: "user",
          plan: "free",
          time_zone: "America/Sao_Paulo",
          has_password: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(requireAdminOnServer()).rejects.toThrow(NOT_FOUND_ERROR);
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it("calls notFound() when /auth/me returns 401 or fails", async () => {
    mockCookiesGet.mockImplementation((name: string) =>
      name === SESSION_COOKIE_NAME ? { value: "expired-session" } : undefined,
    );
    mockHeaders.mockReturnValue(
      new Headers({ cookie: `${SESSION_COOKIE_NAME}=expired-session` }),
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "UNAUTHORIZED",
            type: "authentication",
            message: "Sign in to continue",
            request_id: "req-401",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(requireAdminOnServer()).rejects.toThrow(NOT_FOUND_ERROR);
    expect(mockNotFound).toHaveBeenCalledTimes(1);
  });

  it("returns admin email and safe time zone when /auth/me returns role 'admin'", async () => {
    mockCookiesGet.mockImplementation((name: string) =>
      name === SESSION_COOKIE_NAME ? { value: "admin-session" } : undefined,
    );
    mockHeaders.mockReturnValue(
      new Headers({ cookie: `${SESSION_COOKIE_NAME}=admin-session` }),
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          email: "admin@example.com",
          email_verified: true,
          role: "admin",
          plan: "vip",
          time_zone: "America/Sao_Paulo",
          has_password: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(requireAdminOnServer()).resolves.toEqual({
      email: "admin@example.com",
      timeZone: "America/Sao_Paulo",
    });
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});
