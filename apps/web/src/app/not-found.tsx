import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return {
    title: t("title"),
  };
}

export default async function NotFound() {
  const t = await getTranslations("notFound");

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <section className="w-full space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
          404
        </p>
        <h1 className="font-display text-2xl font-semibold text-card-foreground">
          {t("heading")}
        </h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
        <div className="pt-2">
          <Button asChild>
            <Link href="/">{t("backHome")}</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
