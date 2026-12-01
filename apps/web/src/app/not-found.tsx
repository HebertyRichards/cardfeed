import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getMessages } from "@/lib/i18n";

export function generateMetadata(): Metadata {
  const messages = getMessages();
  return {
    title: messages.notFound.title,
  };
}

export default function NotFound() {
  const messages = getMessages();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <section className="w-full space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
          404
        </p>
        <h1 className="font-display text-2xl font-semibold text-card-foreground">
          {messages.notFound.heading}
        </h1>
        <p className="text-sm text-muted-foreground">
          {messages.notFound.description}
        </p>
        <div className="pt-2">
          <Button asChild>
            <Link href="/">{messages.notFound.backHome}</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
