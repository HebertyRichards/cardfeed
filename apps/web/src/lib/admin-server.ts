import { cache } from "react";
import "server-only";
import { notFound } from "next/navigation";
import { resolveSafeTimeZone } from "@/i18n/format";
import { apiRequest } from "@/lib/api";
import { hasSessionCookie } from "@/lib/session";
import { UserOutSchema, type UserOut } from "@/schema/auth";
import { createTRPCContext } from "@/server/trpc/context";

// The API enforces admin authorization (401/403); the web hides the console behind 404 for non-admins.
async function loadAdminSession(): Promise<{
  email: string;
  timeZone: string;
}> {
  if (!(await hasSessionCookie())) {
    notFound();
  }

  const ctx = await createTRPCContext();
  let user: UserOut;
  try {
    const { data } = await apiRequest("/auth/me", UserOutSchema, {
      method: "GET",
      headers: ctx.apiHeaders,
      acceptStatuses: [200],
    });
    user = data;
  } catch {
    notFound();
  }

  if (user.role !== "admin") {
    notFound();
  }

  return {
    email: user.email,
    timeZone: resolveSafeTimeZone(user.time_zone),
  };
}

export const requireAdminOnServer = cache(loadAdminSession);
