import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMessages } from "@/lib/i18n";
import { DesignPageClient } from "./DesignPageClient";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.design.pageTitle,
    description: messages.design.subtitle,
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const messages = getMessages();
  return <DesignPageClient messages={messages.design} ui={messages.ui} />;
}
