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

export const SignupInSchema = z.object({
  email: z.email(),
  password: z.string().min(10).max(128),
  time_zone: z.string().trim().min(1).max(64),
});
export type SignupIn = z.infer<typeof SignupInSchema>;

export const LoginInSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});
export type LoginIn = z.infer<typeof LoginInSchema>;

export const TokenInSchema = z.object({
  token: z.string().trim().min(1).max(128),
});
export type TokenIn = z.infer<typeof TokenInSchema>;

export const TimeZoneInSchema = z.object({
  time_zone: z.string().trim().min(1).max(64),
});
export type TimeZoneIn = z.infer<typeof TimeZoneInSchema>;

export const UserOutSchema = z.object({
  email: z.string(),
  email_verified: z.boolean(),
  role: RoleSchema,
  plan: PlanSchema,
  time_zone: z.string(),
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

// Client-facing outputs list only the fields screens need (never session_token, state, role, or time_zone).
export const AuthUserOutputSchema = z.object({
  email: z.string(),
  email_verified: z.boolean(),
  plan: PlanSchema,
});
export type AuthUserOutput = z.infer<typeof AuthUserOutputSchema>;

export const AuthSessionOutputSchema = z.object({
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

export const GoogleStartClientOutputSchema = z.object({
  authorization_url: z.url().refine(isHttpsUrl, "Must use https"),
});
export type GoogleStartClientOutput = z.infer<
  typeof GoogleStartClientOutputSchema
>;
