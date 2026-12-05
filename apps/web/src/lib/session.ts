import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/lib/auth-cookies";
import { createTRPCContext } from "@/server/trpc/context";
import { createCaller } from "@/server/trpc/root";

export async function hasSessionCookie(): Promise<boolean> {
  const cookieStore = await cookies();
  return Boolean(cookieStore.get(SESSION_COOKIE_NAME)?.value?.trim());
}

// A stale cookie (session revoked or expired in Redis) must not count: /login and /signup would bounce it
// back to a page that sends it to /login again, and the user could never sign in.
export async function hasActiveSession(): Promise<boolean> {
  if (!(await hasSessionCookie())) {
    return false;
  }

  try {
    const ctx = await createTRPCContext();
    await createCaller(ctx).auth.me();
    return true;
  } catch {
    return false;
  }
}
