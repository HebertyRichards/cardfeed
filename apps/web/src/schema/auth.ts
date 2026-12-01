import { z } from "zod";

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export const RoleSchema = z.enum(["user", "admin"]);
export type Role = z.infer<typeof RoleSchema>;

export const PlanSchema = z.enum(["free", "vip"]);
export type Plan = z.infer<typeof PlanSchema>;

export const SignupInSchema = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(10).max(128),
  time_zone: z.string().trim().min(1).max(64),
});
export type SignupIn = z.infer<typeof SignupInSchema>;

export const LoginInSchema = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginIn = z.infer<typeof LoginInSchema>;

export const TokenInSchema = z.strictObject({
  token: z.string().trim().min(1).max(128),
});
export type TokenIn = z.infer<typeof TokenInSchema>;

export const TimeZoneInSchema = z.strictObject({
  time_zone: z.string().trim().min(1).max(64),
});
export type TimeZoneIn = z.infer<typeof TimeZoneInSchema>;

export const GoogleCallbackInSchema = z.strictObject({
  code: z.string().trim().min(1).max(2048),
  state: z.string().trim().min(1).max(128),
});
export type GoogleCallbackIn = z.infer<typeof GoogleCallbackInSchema>;

export const ForgotPasswordInSchema = z.strictObject({
  email: z.email().max(254),
});
export type ForgotPasswordIn = z.infer<typeof ForgotPasswordInSchema>;

export const ResetPasswordInSchema = z.strictObject({
  token: z.string().trim().min(1).max(128),
  password: z.string().min(10).max(128),
});
export type ResetPasswordIn = z.infer<typeof ResetPasswordInSchema>;

export const ChangePasswordInSchema = z.strictObject({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(10).max(128),
});
export type ChangePasswordIn = z.infer<typeof ChangePasswordInSchema>;

export const ChangeEmailInSchema = z.strictObject({
  new_email: z.email().max(254),
  current_password: z.string().min(1).max(128),
});
export type ChangeEmailIn = z.infer<typeof ChangeEmailInSchema>;

export const ConfirmEmailChangeInSchema = z.strictObject({
  token: z.string().trim().min(1).max(128),
});
export type ConfirmEmailChangeIn = z.infer<typeof ConfirmEmailChangeInSchema>;

export const UserOutSchema = z.object({
  email: z.string(),
  email_verified: z.boolean(),
  role: RoleSchema,
  plan: PlanSchema,
  time_zone: z.string(),
  has_password: z.boolean(),
});
export type UserOut = z.infer<typeof UserOutSchema>;

export const SessionOutSchema = z.object({
  session_token: z.string().min(1),
  expires_at: z.iso.datetime({ offset: true }),
  user: UserOutSchema,
});
export type SessionOut = z.infer<typeof SessionOutSchema>;

export const GoogleStartOutSchema = z.object({
  authorization_url: z.url().refine(isHttpsUrl, "Must use https"),
  state: z.string().min(1).max(128),
});
export type GoogleStartOut = z.infer<typeof GoogleStartOutSchema>;

export const AuthVoidInputSchema = z.void();
export type AuthVoidInput = z.infer<typeof AuthVoidInputSchema>;

// Client-facing outputs derive from the API schemas so session_token, state, role, and time_zone never leave the server.
export const AuthUserOutputSchema = UserOutSchema.pick({
  email: true,
  email_verified: true,
  plan: true,
  has_password: true,
});
export type AuthUserOutput = z.infer<typeof AuthUserOutputSchema>;

export const AuthSessionOutputSchema = SessionOutSchema.pick({
  user: true,
}).extend({
  user: AuthUserOutputSchema,
});
export type AuthSessionOutput = z.infer<typeof AuthSessionOutputSchema>;

export const LogoutOutputSchema = z.object({
  ok: z.literal(true),
});
export type LogoutOutput = z.infer<typeof LogoutOutputSchema>;

export const VerifyEmailOutputSchema = z.object({
  verified: z.literal(true),
});
export type VerifyEmailOutput = z.infer<typeof VerifyEmailOutputSchema>;

export const ResendVerificationOutputSchema = z.object({
  sent: z.literal(true),
});
export type ResendVerificationOutput = z.infer<
  typeof ResendVerificationOutputSchema
>;

export const ForgotPasswordOutputSchema = z.object({
  sent: z.literal(true),
});
export type ForgotPasswordOutput = z.infer<typeof ForgotPasswordOutputSchema>;

export const ResetPasswordOutputSchema = z.object({
  reset: z.literal(true),
});
export type ResetPasswordOutput = z.infer<typeof ResetPasswordOutputSchema>;

export const ChangePasswordOutputSchema = z.object({
  changed: z.literal(true),
});
export type ChangePasswordOutput = z.infer<typeof ChangePasswordOutputSchema>;

export const ChangeEmailOutputSchema = z.object({
  sent: z.literal(true),
});
export type ChangeEmailOutput = z.infer<typeof ChangeEmailOutputSchema>;

export const ConfirmEmailChangeOutputSchema = z.object({
  confirmed: z.literal(true),
});
export type ConfirmEmailChangeOutput = z.infer<
  typeof ConfirmEmailChangeOutputSchema
>;

export const GoogleStartClientOutputSchema = GoogleStartOutSchema.pick({
  authorization_url: true,
});
export type GoogleStartClientOutput = z.infer<
  typeof GoogleStartClientOutputSchema
>;

export const LoginFormSchema = LoginInSchema.extend({
  password: z.string().min(10).max(128),
});
export type LoginFormValues = z.infer<typeof LoginFormSchema>;

export const SignupFormSchema = SignupInSchema.omit({ time_zone: true });
export type SignupFormValues = z.infer<typeof SignupFormSchema>;

export const ForgotPasswordFormSchema = ForgotPasswordInSchema;
export type ForgotPasswordFormValues = z.infer<typeof ForgotPasswordFormSchema>;

export const ResetPasswordFormSchema = z
  .strictObject({
    password: z.string().min(10).max(128),
    confirm_password: z.string().min(1).max(128),
  })
  .refine((values) => values.password === values.confirm_password, {
    path: ["confirm_password"],
  });
export type ResetPasswordFormValues = z.infer<typeof ResetPasswordFormSchema>;

export const ChangePasswordFormSchema = z
  .strictObject({
    current_password: z.string().min(1).max(128),
    new_password: z.string().min(10).max(128),
    confirm_password: z.string().min(1).max(128),
  })
  .refine((values) => values.new_password === values.confirm_password, {
    path: ["confirm_password"],
  });
export type ChangePasswordFormValues = z.infer<typeof ChangePasswordFormSchema>;

export const ChangeEmailFormSchema = ChangeEmailInSchema;
export type ChangeEmailFormValues = z.infer<typeof ChangeEmailFormSchema>;

type AuthFormValidationMessages = {
  emailInvalid: string;
  passwordTooShort: string;
  passwordTooLong: string;
};

export function createLoginFormSchema(messages: AuthFormValidationMessages) {
  return LoginFormSchema.extend({
    email: z.email(messages.emailInvalid).max(254, messages.emailInvalid),
    password: z
      .string()
      .min(10, messages.passwordTooShort)
      .max(128, messages.passwordTooLong),
  });
}

export function createSignupFormSchema(messages: AuthFormValidationMessages) {
  return SignupFormSchema.extend({
    email: z.email(messages.emailInvalid).max(254, messages.emailInvalid),
    password: z
      .string()
      .min(10, messages.passwordTooShort)
      .max(128, messages.passwordTooLong),
  });
}

export function createForgotPasswordFormSchema(messages: {
  emailInvalid: string;
}) {
  return ForgotPasswordFormSchema.extend({
    email: z.email(messages.emailInvalid).max(254, messages.emailInvalid),
  });
}

export function createResetPasswordFormSchema(messages: {
  passwordTooShort: string;
  passwordTooLong: string;
  passwordsMismatch: string;
}) {
  return z
    .strictObject({
      password: z
        .string()
        .min(10, messages.passwordTooShort)
        .max(128, messages.passwordTooLong),
      confirm_password: z
        .string()
        .min(1, messages.passwordsMismatch)
        .max(128, messages.passwordTooLong),
    })
    .refine((values) => values.password === values.confirm_password, {
      message: messages.passwordsMismatch,
      path: ["confirm_password"],
    });
}

export function createChangePasswordFormSchema(messages: {
  currentPasswordRequired: string;
  passwordTooShort: string;
  passwordTooLong: string;
  passwordsMismatch: string;
}) {
  return z
    .strictObject({
      current_password: z
        .string()
        .min(1, messages.currentPasswordRequired)
        .max(128, messages.passwordTooLong),
      new_password: z
        .string()
        .min(10, messages.passwordTooShort)
        .max(128, messages.passwordTooLong),
      confirm_password: z
        .string()
        .min(1, messages.passwordsMismatch)
        .max(128, messages.passwordTooLong),
    })
    .refine((values) => values.new_password === values.confirm_password, {
      message: messages.passwordsMismatch,
      path: ["confirm_password"],
    });
}

export function createChangeEmailFormSchema(messages: {
  emailInvalid: string;
  currentPasswordRequired: string;
  passwordTooLong: string;
}) {
  return ChangeEmailFormSchema.extend({
    new_email: z.email(messages.emailInvalid).max(254, messages.emailInvalid),
    current_password: z
      .string()
      .min(1, messages.currentPasswordRequired)
      .max(128, messages.passwordTooLong),
  });
}
