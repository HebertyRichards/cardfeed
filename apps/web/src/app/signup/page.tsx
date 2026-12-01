import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMessages } from "@/lib/i18n";
import { hasSessionCookie } from "@/lib/session";
import { SignupPageClient } from "./SignupPageClient";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.auth.signup.pageTitle,
    description: messages.auth.signup.subheading,
  };
}

export default async function SignupPage() {
  if (await hasSessionCookie()) {
    redirect("/");
  }

  const messages = getMessages();

  return (
    <SignupPageClient appName={messages.app.name} messages={messages.auth} />
  );
}
