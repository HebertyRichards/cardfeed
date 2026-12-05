import { Skeleton } from "@/components/ui/skeleton";

export default function HomeLoading() {
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-4 px-4 py-10"
      aria-busy="true"
    >
      <section className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="mt-3 h-9 w-4/5" />
        <Skeleton className="mt-3 h-5 w-full" />

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <Skeleton className="h-11 w-full sm:flex-1" />
          <Skeleton className="h-11 w-full sm:flex-1" />
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    </main>
  );
}
