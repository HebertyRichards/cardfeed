"use client";

import Link from "next/link";
import { Layers, MessageCircle, Repeat2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function HomePageClient() {
  const tApp = useTranslations("app");
  const tHome = useTranslations("home");

  const points = [
    {
      key: "feed",
      Icon: Layers,
      tone: "bg-secondary text-primary",
      title: tHome("points.feedTitle"),
      description: tHome("points.feedDescription"),
    },
    {
      key: "review",
      Icon: Repeat2,
      tone: "bg-success-soft text-success-text",
      title: tHome("points.reviewTitle"),
      description: tHome("points.reviewDescription"),
    },
    {
      key: "tutor",
      Icon: MessageCircle,
      tone: "bg-accent text-accent-foreground",
      title: tHome("points.tutorTitle"),
      description: tHome("points.tutorDescription"),
    },
  ] as const;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-10">
      <section
        aria-labelledby="home-heading"
        className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8"
      >
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
          {tApp("name")}
        </p>

        <h1
          id="home-heading"
          className="mt-2 font-display text-3xl font-bold tracking-tight text-card-foreground sm:text-4xl"
        >
          {tHome("heading")}
        </h1>

        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          {tHome("subheading")}
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Button
            asChild
            size="lg"
            data-testid="home-signup-link"
            className="w-full sm:flex-1"
          >
            <Link href="/signup">{tHome("signUp")}</Link>
          </Button>
          <Button
            asChild
            variant="outline"
            size="lg"
            data-testid="home-login-link"
            className="w-full sm:flex-1"
          >
            <Link href="/login">{tHome("signIn")}</Link>
          </Button>
        </div>
      </section>

      <ul className="grid gap-3 sm:grid-cols-3">
        {points.map(({ key, Icon, tone, title, description }) => (
          <li
            key={key}
            className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-col sm:gap-2.5"
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tone}`}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-sm font-semibold text-card-foreground">
                {title}
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {description}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
