import { describe, expect, it } from "vitest";
import {
  AuthSessionOutputSchema,
  AuthUserOutputSchema,
  createLoginFormSchema,
  createSignupFormSchema,
  GoogleCallbackInSchema,
  GoogleStartClientOutputSchema,
  GoogleStartOutSchema,
  LoginInSchema,
  SessionOutSchema,
  SignupInSchema,
  TimeZoneInSchema,
  TokenInSchema,
  UserOutSchema,
} from "./auth";

describe("auth schemas", () => {
  it("strips extra and server-only fields from API outputs", () => {
    const rawUser = {
      email: "learner@example.com",
      email_verified: true,
      role: "admin",
      plan: "vip",
      time_zone: "America/Sao_Paulo",
      password_hash: "leaked-hash",
    };

    const parsedUser = UserOutSchema.parse(rawUser);
    expect(parsedUser).toEqual({
      email: "learner@example.com",
      email_verified: true,
      role: "admin",
      plan: "vip",
      time_zone: "America/Sao_Paulo",
    });
    expect("password_hash" in parsedUser).toBe(false);

    const publicUser = AuthUserOutputSchema.parse(rawUser);
    expect(publicUser).toEqual({
      email: "learner@example.com",
      email_verified: true,
      plan: "vip",
    });
    expect("role" in publicUser).toBe(false);
    expect("time_zone" in publicUser).toBe(false);
    expect("password_hash" in publicUser).toBe(false);

    const rawSession = {
      session_token: "opaque-secret",
      expires_at: "2026-12-30T12:00:00Z",
      user: rawUser,
      internal_trace: "drop-me",
    };

    const parsedSession = SessionOutSchema.parse(rawSession);
    expect("internal_trace" in parsedSession).toBe(false);

    const publicSession = AuthSessionOutputSchema.parse(rawSession);
    expect(publicSession).toEqual({
      user: {
        email: "learner@example.com",
        email_verified: true,
        plan: "vip",
      },
    });
    expect("session_token" in publicSession).toBe(false);
    expect("expires_at" in publicSession).toBe(false);

    const rawGoogleStart = {
      authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?x=1",
      state: "secret-state-token",
      debug_nonce: "drop-me",
    };
    const parsedGoogleStart = GoogleStartOutSchema.parse(rawGoogleStart);
    expect("debug_nonce" in parsedGoogleStart).toBe(false);

    const clientGoogleStart =
      GoogleStartClientOutputSchema.parse(rawGoogleStart);
    expect(clientGoogleStart).toEqual({
      authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?x=1",
    });
    expect("state" in clientGoogleStart).toBe(false);
    expect(
      GoogleStartClientOutputSchema.safeParse({
        authorization_url: "http://accounts.google.com/o/oauth2/v2/auth",
      }).success,
    ).toBe(false);
  });

  it("rejects over-long inputs and unknown keys", () => {
    expect(
      SignupInSchema.safeParse({
        email: "learner@example.com",
        password: "a".repeat(129),
        time_zone: "America/Sao_Paulo",
      }).success,
    ).toBe(false);

    expect(
      SignupInSchema.safeParse({
        email: "learner@example.com",
        password: "valid-password-123",
        time_zone: "Z".repeat(65),
      }).success,
    ).toBe(false);

    expect(
      SignupInSchema.safeParse({
        email: `${"a".repeat(245)}@example.com`,
        password: "valid-password-123",
        time_zone: "UTC",
      }).success,
    ).toBe(false);

    expect(
      LoginInSchema.safeParse({
        email: "learner@example.com",
        password: "a".repeat(129),
      }).success,
    ).toBe(false);

    expect(
      LoginInSchema.safeParse({
        email: "learner@example.com",
        password: "valid-password-123",
        role: "admin",
      }).success,
    ).toBe(false);

    expect(
      TokenInSchema.safeParse({ token: "t".repeat(129) }).success,
    ).toBe(false);

    expect(
      TimeZoneInSchema.safeParse({ time_zone: "z".repeat(65) }).success,
    ).toBe(false);

    expect(
      GoogleCallbackInSchema.safeParse({
        code: "c".repeat(2049),
        state: "valid-state",
      }).success,
    ).toBe(false);

    expect(
      GoogleCallbackInSchema.safeParse({
        code: "valid-code",
        state: "s".repeat(129),
      }).success,
    ).toBe(false);

    const messages = {
      emailInvalid: "Invalid email",
      passwordTooShort: "Too short",
      passwordTooLong: "Too long",
    };

    const loginResult = createLoginFormSchema(messages).safeParse({
      email: "learner@example.com",
      password: "a".repeat(129),
    });
    expect(loginResult.success).toBe(false);

    const signupResult = createSignupFormSchema(messages).safeParse({
      email: "learner@example.com",
      password: "short",
    });
    expect(signupResult.success).toBe(false);
  });
});
