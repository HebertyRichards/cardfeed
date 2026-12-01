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

  const ctx = await createTRPCContext();
  const caller = createCaller(ctx);
  const queryClient = getQueryClient();

  try {
    const data = await caller.srs.today({ language: DEFAULT_STUDY_LANGUAGE });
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

  if (nextPath === "/feed") {
    try {
      const usage = await caller.feed.usage();
      queryClient.setQueryData(trpc.feed.usage.queryKey(), usage);
    } catch {
      // Usage is non-blocking; feed study keeps working when AI/usage is unavailable.
    }
  }
}

export async function loadPersonalWordsOnServer() {
  if (!(await hasSessionCookie())) {
    redirect(`/login?next=${encodeURIComponent("/words")}`);
  }

  const ctx = await createTRPCContext();
  const caller = createCaller(ctx);
  const queryClient = getQueryClient();

  try {
    const data = await caller.srs.words({ language: DEFAULT_STUDY_LANGUAGE });
    queryClient.setQueryData(
      trpc.srs.words.queryKey({ language: DEFAULT_STUDY_LANGUAGE }),
      data,
    );
  } catch (error: unknown) {
    if (error instanceof TRPCError && error.code === "UNAUTHORIZED") {
      redirect(`/login?next=${encodeURIComponent("/words")}`);
    }
  }

  try {
    const usage = await caller.feed.usage();
    queryClient.setQueryData(trpc.feed.usage.queryKey(), usage);
  } catch {
    // Usage is non-blocking; personal word list keeps working when AI/usage is unavailable.
  }
}
