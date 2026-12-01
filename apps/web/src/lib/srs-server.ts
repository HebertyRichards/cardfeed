import "server-only";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";
import { hasSessionCookie } from "@/lib/session";
import type { Language } from "@/schema/curriculum";
import { createTRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { getQueryClient, trpc } from "@/server/trpc/server";

export const DEFAULT_STUDY_LANGUAGE: Language = "en-US";

export async function loadTodayQueueOnServer(nextPath: "/feed" | "/review") {
  if (!(await hasSessionCookie())) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  try {
    const ctx = await createTRPCContext();
    const caller = createCaller(ctx);
    const data = await caller.srs.today({ language: DEFAULT_STUDY_LANGUAGE });
    const queryClient = getQueryClient();
    queryClient.setQueryData(
      trpc.srs.today.queryKey({ language: DEFAULT_STUDY_LANGUAGE }),
      data,
    );
  } catch (error: unknown) {
    if (error instanceof TRPCError && error.code === "UNAUTHORIZED") {
      redirect(`/login?next=${encodeURIComponent(nextPath)}`);
    }
    if (error instanceof TRPCError && error.message === "ACCOUNT_PAUSED") {
      redirect("/account");
    }
    // Leave query unseeded on transient API errors so the client renders a clean error state with retry.
  }
}
