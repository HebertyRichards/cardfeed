import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { VerifyEmailPageClient } from "./VerifyEmailPageClient";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.auth.verifyEmail.pageTitle,
    description: messages.auth.verifyEmail.verifying,
  };
}

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const token = rawToken?.trim() || null;
  const messages = getMessages();

  return (
    <VerifyEmailPageClient
      appName={messages.app.name}
      messages={messages.auth}
      token={token}
    />
  );
}
