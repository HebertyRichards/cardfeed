"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <section className="w-full space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-destructive">
          Erro
        </p>
        <h1 className="font-display text-2xl font-semibold text-card-foreground">
          Algo deu errado
        </h1>
        <p className="text-sm text-muted-foreground">
          Não foi possível carregar esta página agora. Tente novamente em
          instantes.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Button type="button" onClick={reset}>
            Tentar novamente
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">Voltar ao início</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
