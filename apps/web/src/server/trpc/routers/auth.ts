import "server-only";
import { TRPCError } from "@trpc/server";
import { apiRequest, apiRequestVoid } from "@/lib/api";
import {
  buildClearSessionCookieOptions,
  buildGoogleStateCookieOptions,
  buildSessionCookieOptions,
  GOOGLE_STATE_COOKIE_NAME,
  serializeCookie,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-cookies";
import {
  AuthSessionOutputSchema,
  AuthUserOutputSchema,
  AuthVoidInputSchema,
  GoogleStartClientOutputSchema,
  GoogleStartOutSchema,
  LoginInSchema,
  LogoutOutputSchema,
  ResendVerificationOutputSchema,
  SessionOutSchema,
  SignupInSchema,
  TimeZoneInSchema,
  TokenInSchema,
  UserOutSchema,
  VerifyEmailOutputSchema,
  type AuthUserOutput,
  type UserOut,
} from "@/schema/auth";
import { mapApiErrorToTRPCError } from "../errors";
import { createTRPCRouter, protectedProcedure, publicProcedure } from "../init";

function pickPublicUser(user: UserOut): AuthUserOutput {
  return {
    email: user.email,
    email_verified: user.email_verified,
    plan: user.plan,
  };
}

function appendSessionCookie(
  resHeaders: Headers,
  sessionToken: string,
  expiresAtIso: string,
) {
  const expiresAt = new Date(expiresAtIso);
  resHeaders.append(
    "set-cookie",
    serializeCookie(
      SESSION_COOKIE_NAME,
      sessionToken,
      buildSessionCookieOptions(expiresAt),
    ),
  );
}

export const authRouter = createTRPCRouter({
  signup: publicProcedure
    .input(SignupInSchema)
    .output(AuthSessionOutputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest("/auth/signup", SessionOutSchema, {
          method: "POST",
          body: {
            email: input.email,
            password: input.password,
            time_zone: input.time_zone,
          },
          headers: ctx.apiHeaders,
          acceptStatuses: [201],
        });

        appendSessionCookie(ctx.resHeaders, data.session_token, data.expires_at);
        return { user: pickPublicUser(data.user) };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  login: publicProcedure
    .input(LoginInSchema)
    .output(AuthSessionOutputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest("/auth/login", SessionOutSchema, {
          method: "POST",
          body: {
            email: input.email,
            password: input.password,
          },
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });

        appendSessionCookie(ctx.resHeaders, data.session_token, data.expires_at);
        return { user: pickPublicUser(data.user) };
      } catch (error: unknown) {
        const mapped = mapApiErrorToTRPCError(error);
        if (mapped.code === "UNAUTHORIZED") {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "INVALID_CREDENTIALS",
          });
        }
        throw mapped;
      }
    }),

  logout: publicProcedure
    .input(AuthVoidInputSchema)
    .output(LogoutOutputSchema)
    .mutation(async ({ ctx }) => {
      try {
        if (ctx.sessionId) {
          await apiRequestVoid("/auth/logout", {
            method: "POST",
            headers: ctx.apiHeaders,
            acceptStatuses: [204],
          });
        }
      } catch {
        // Always clear the local session cookie even if FastAPI is unreachable or rejects the token.
      } finally {
        ctx.resHeaders.append(
          "set-cookie",
          serializeCookie(
            SESSION_COOKIE_NAME,
            "",
            buildClearSessionCookieOptions(),
          ),
        );
      }

      return { ok: true as const };
    }),

  me: protectedProcedure
    .input(AuthVoidInputSchema)
    .output(AuthUserOutputSchema)
    .query(async ({ ctx }) => {
      try {
        const { data } = await apiRequest("/auth/me", UserOutSchema, {
          method: "GET",
          headers: ctx.apiHeaders,
          acceptStatuses: [200],
        });
        return pickPublicUser(data);
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  verifyEmail: publicProcedure
    .input(TokenInSchema)
    .output(VerifyEmailOutputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        await apiRequestVoid("/auth/email/verify", {
          method: "POST",
          body: { token: input.token },
          headers: ctx.apiHeaders,
          acceptStatuses: [204],
        });
        return { verified: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  resendVerification: protectedProcedure
    .input(AuthVoidInputSchema)
    .output(ResendVerificationOutputSchema)
    .mutation(async ({ ctx }) => {
      try {
        await apiRequestVoid("/auth/email/resend", {
          method: "POST",
          headers: ctx.apiHeaders,
          acceptStatuses: [202],
        });
        return { sent: true as const };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),

  googleStart: publicProcedure
    .input(TimeZoneInSchema)
    .output(GoogleStartClientOutputSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        const { data } = await apiRequest(
          "/auth/google/start",
          GoogleStartOutSchema,
          {
            method: "POST",
            body: { time_zone: input.time_zone },
            headers: ctx.apiHeaders,
            acceptStatuses: [200],
          },
        );

        ctx.resHeaders.append(
          "set-cookie",
          serializeCookie(
            GOOGLE_STATE_COOKIE_NAME,
            data.state,
            buildGoogleStateCookieOptions(),
          ),
        );

        return { authorization_url: data.authorization_url };
      } catch (error: unknown) {
        throw mapApiErrorToTRPCError(error);
      }
    }),
});
