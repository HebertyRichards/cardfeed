import "server-only";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";
import { resolveSafeTimeZone } from "@/i18n/format";
import { apiRequest } from "@/lib/api";
import { hasSessionCookie } from "@/lib/session";
import { AuthUserOutputSchema, UserOutSchema } from "@/schema/auth";
import { createTRPCContext, type TRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { getQueryClient, trpc } from "@/server/trpc/server";

const ACCOUNT_LOGIN_PATH = `/login?next=${encodeURIComponent("/account")}`;

// auth.me strips time_zone from its client output, so the profile time zone is read here and only
// handed to the account page's intl provider.
async function loadProfileTimeZone(ctx: TRPCContext): Promise<string> {
  try {
    const { data } = await apiRequest("/auth/me", UserOutSchema, {
      method: "GET",
      headers: ctx.apiHeaders,
      acceptStatuses: [200],
    });
    const queryClient = getQueryClient();
    queryClient.setQueryData(
      trpc.auth.me.queryKey(),
      AuthUserOutputSchema.parse(data),
    );
    return resolveSafeTimeZone(data.time_zone);
  } catch {
    return "UTC";
  }
}

async function seedBillingStatus(ctx: TRPCContext): Promise<void> {
  try {
    const caller = createCaller(ctx);
    const data = await caller.billing.status();
    const queryClient = getQueryClient();
    queryClient.setQueryData(trpc.billing.status.queryKey(), data);
  } catch (error: unknown) {
    if (error instanceof TRPCError && error.code === "UNAUTHORIZED") {
      redirect(ACCOUNT_LOGIN_PATH);
    }
    // Leave query unseeded on transient API errors so the client renders a clean error state with retry.
  }
}

export async function loadAccountOnServer(): Promise<{ timeZone: string }> {
  if (!(await hasSessionCookie())) {
    redirect(ACCOUNT_LOGIN_PATH);
  }

  const ctx = await createTRPCContext();
  const [, timeZone] = await Promise.all([
    seedBillingStatus(ctx),
    loadProfileTimeZone(ctx),
  ]);
  return { timeZone };
}
