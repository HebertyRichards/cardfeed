"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("errorBoundary");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <section className="w-full space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-destructive">
          {t("eyebrow")}
        </p>
        <h1 className="font-display text-2xl font-semibold text-card-foreground">
          {t("heading")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Button type="button" onClick={reset}>
            {t("retry")}
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">{t("backHome")}</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
