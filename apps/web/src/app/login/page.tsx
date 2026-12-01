import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { parseGoogleCallbackError } from "@/lib/auth-errors";
import { getMessages } from "@/lib/i18n";
import { resolveSafeNextPath } from "@/lib/safe-redirect";
import { hasSessionCookie } from "@/lib/session";
import { LoginPageClient } from "./LoginPageClient";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.auth.login.pageTitle,
    description: messages.auth.login.subheading,
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string | string[];
    next?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = resolveSafeNextPath(rawNext);

  if (await hasSessionCookie()) {
    redirect(nextPath);
  }

  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError = parseGoogleCallbackError(rawError);
  const messages = getMessages();

  return (
    <LoginPageClient
      appName={messages.app.name}
      messages={messages.auth}
      initialError={initialError}
      nextPath={nextPath}
    />
  );
}
