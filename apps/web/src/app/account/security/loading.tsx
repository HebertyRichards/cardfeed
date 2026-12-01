import { Skeleton } from "@/components/ui/skeleton";

export default function AccountLoading() {
  return (
    <div className="min-h-dvh bg-background" aria-busy="true">
      <div className="border-b border-border bg-background/95">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-4">
          <Skeleton className="h-4 w-20" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-12 rounded-full" />
            <Skeleton className="h-7 w-16 rounded-full" />
            <Skeleton className="h-7 w-14 rounded-full" />
            <Skeleton className="h-7 w-14 rounded-full" />
          </div>
        </div>
      </div>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-64" />
        </div>
        <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="mt-2 h-5 w-48" />
        </section>
        <section className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-4">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
        </section>
      </main>
    </div>
  );
}
