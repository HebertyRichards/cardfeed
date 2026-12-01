import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { parseGoogleCallbackError } from "@/lib/auth-errors";
import { getMessages } from "@/lib/i18n";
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
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  if (await hasSessionCookie()) {
    redirect("/");
  }

  const params = await searchParams;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const initialError = parseGoogleCallbackError(rawError);
  const messages = getMessages();

  return (
    <LoginPageClient
      appName={messages.app.name}
      messages={messages.auth}
      initialError={initialError}
    />
  );
}
