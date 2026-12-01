import { describe, expect, it } from "vitest";
import {
  AuthSessionOutputSchema,
  AuthUserOutputSchema,
  ChangeEmailInSchema,
  ChangeEmailOutputSchema,
  ChangePasswordInSchema,
  ChangePasswordOutputSchema,
  ConfirmEmailChangeInSchema,
  ConfirmEmailChangeOutputSchema,
  createChangeEmailFormSchema,
  createChangePasswordFormSchema,
  createForgotPasswordFormSchema,
  createLoginFormSchema,
  createResetPasswordFormSchema,
  createSignupFormSchema,
  ForgotPasswordInSchema,
  ForgotPasswordOutputSchema,
  GoogleCallbackInSchema,
  GoogleStartClientOutputSchema,
  GoogleStartOutSchema,
  LoginInSchema,
  ResetPasswordInSchema,
  ResetPasswordOutputSchema,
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
      has_password: true,
      password_hash: "leaked-hash",
    };

    const parsedUser = UserOutSchema.parse(rawUser);
    expect(parsedUser).toEqual({
      email: "learner@example.com",
      email_verified: true,
      role: "admin",
      plan: "vip",
      time_zone: "America/Sao_Paulo",
      has_password: true,
    });
    expect("password_hash" in parsedUser).toBe(false);

    const publicUser = AuthUserOutputSchema.parse(rawUser);
    expect(publicUser).toEqual({
      email: "learner@example.com",
      email_verified: true,
      plan: "vip",
      has_password: true,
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
        has_password: true,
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

  it("validates forgot, reset, change password, change email, and confirm email change schemas strictly", () => {
    expect(
      ForgotPasswordInSchema.safeParse({ email: "learner@example.com" })
        .success,
    ).toBe(true);
    expect(
      ForgotPasswordInSchema.safeParse({ email: "not-an-email" }).success,
    ).toBe(false);
    expect(
      ForgotPasswordInSchema.safeParse({
        email: "learner@example.com",
        extra: true,
      }).success,
    ).toBe(false);
    expect(ForgotPasswordOutputSchema.parse({ sent: true, extra: 1 })).toEqual({
      sent: true,
    });

    expect(
      ResetPasswordInSchema.safeParse({
        token: "reset-token-123",
        password: "new-valid-password",
      }).success,
    ).toBe(true);
    expect(
      ResetPasswordInSchema.safeParse({
        token: "reset-token-123",
        password: "short",
      }).success,
    ).toBe(false);
    expect(
      ResetPasswordInSchema.safeParse({
        token: "reset-token-123",
        password: "p".repeat(129),
      }).success,
    ).toBe(false);
    expect(
      ResetPasswordInSchema.safeParse({
        token: "   ",
        password: "new-valid-password",
      }).success,
    ).toBe(false);
    expect(
      ResetPasswordInSchema.safeParse({
        token: "reset-token-123",
        password: "new-valid-password",
        role: "admin",
      }).success,
    ).toBe(false);
    expect(ResetPasswordOutputSchema.parse({ reset: true, extra: 1 })).toEqual({
      reset: true,
    });

    expect(
      ChangePasswordInSchema.safeParse({
        current_password: "old-password",
        new_password: "brand-new-password",
      }).success,
    ).toBe(true);
    expect(
      ChangePasswordInSchema.safeParse({
        current_password: "",
        new_password: "brand-new-password",
      }).success,
    ).toBe(false);
    expect(
      ChangePasswordInSchema.safeParse({
        current_password: "old-password",
        new_password: "short",
      }).success,
    ).toBe(false);
    expect(
      ChangePasswordInSchema.safeParse({
        current_password: "old-password",
        new_password: "brand-new-password",
        extra: "nope",
      }).success,
    ).toBe(false);
    expect(
      ChangePasswordOutputSchema.parse({ changed: true, extra: 1 }),
    ).toEqual({ changed: true });

    expect(
      ChangeEmailInSchema.safeParse({
        new_email: "updated@example.com",
        current_password: "old-password",
      }).success,
    ).toBe(true);
    expect(
      ChangeEmailInSchema.safeParse({
        new_email: "bad-email",
        current_password: "old-password",
      }).success,
    ).toBe(false);
    expect(
      ChangeEmailInSchema.safeParse({
        new_email: "updated@example.com",
        current_password: "",
      }).success,
    ).toBe(false);
    expect(
      ChangeEmailInSchema.safeParse({
        new_email: "updated@example.com",
        current_password: "old-password",
        plan: "vip",
      }).success,
    ).toBe(false);
    expect(ChangeEmailOutputSchema.parse({ sent: true, extra: 1 })).toEqual({
      sent: true,
    });

    expect(
      ConfirmEmailChangeInSchema.safeParse({ token: "email-token-123" })
        .success,
    ).toBe(true);
    expect(
      ConfirmEmailChangeInSchema.safeParse({ token: "" }).success,
    ).toBe(false);
    expect(
      ConfirmEmailChangeInSchema.safeParse({
        token: "email-token-123",
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      ConfirmEmailChangeOutputSchema.parse({ confirmed: true, extra: 1 }),
    ).toEqual({ confirmed: true });

    expect(
      createForgotPasswordFormSchema({ emailInvalid: "Invalid" }).safeParse({
        email: "bad",
      }).success,
    ).toBe(false);

    expect(
      createResetPasswordFormSchema({
        passwordTooShort: "Short",
        passwordTooLong: "Long",
        passwordsMismatch: "Mismatch",
      }).safeParse({
        password: "valid-password-123",
        confirm_password: "different-password-123",
      }).success,
    ).toBe(false);

    expect(
      createChangePasswordFormSchema({
        currentPasswordRequired: "Required",
        passwordTooShort: "Short",
        passwordTooLong: "Long",
        passwordsMismatch: "Mismatch",
      }).safeParse({
        current_password: "current-password-123",
        new_password: "new-password-1234",
        confirm_password: "mismatch-password",
      }).success,
    ).toBe(false);

    expect(
      createChangeEmailFormSchema({
        emailInvalid: "Invalid",
        currentPasswordRequired: "Required",
        passwordTooLong: "Long",
      }).safeParse({
        new_email: "valid@example.com",
        current_password: "",
      }).success,
    ).toBe(false);
  });
});
