"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="pt-BR">
      <body className="bg-background text-foreground font-sans antialiased">
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 py-12 text-center">
          <section className="w-full space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-destructive">
              Erro
            </p>
            <h1 className="font-display text-2xl font-semibold text-card-foreground">
              Erro inesperado na aplicação
            </h1>
            <p className="text-sm text-muted-foreground">
              Recarregue a página ou tente novamente.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-xs hover:bg-primary/90 cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
