import "server-only";
import { redirect } from "next/navigation";
import { TRPCError } from "@trpc/server";
import { hasSessionCookie } from "@/lib/session";
import { createTRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";
import { getQueryClient, trpc } from "@/server/trpc/server";

export async function loadAccountOnServer() {
  if (!(await hasSessionCookie())) {
    redirect(`/login?next=${encodeURIComponent("/account/security")}`);
  }

  try {
    const ctx = await createTRPCContext();
    const caller = createCaller(ctx);
    const data = await caller.auth.me();
    const queryClient = getQueryClient();
    queryClient.setQueryData(trpc.auth.me.queryKey(), data);
  } catch (error: unknown) {
    if (error instanceof TRPCError && error.code === "UNAUTHORIZED") {
      redirect(`/login?next=${encodeURIComponent("/account/security")}`);
    }
    // Leave query unseeded on transient API errors so the client renders a clean error state with retry.
  }
}
