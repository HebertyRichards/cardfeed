import { Skeleton } from "@/components/ui/skeleton";

export default function HomeLoading() {
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center px-4 py-10"
      aria-busy="true"
    >
      <section className="rounded-xl border border-border bg-card p-6 shadow-xs">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-64" />
        </div>

        <div className="mt-6 space-y-2 rounded-lg border border-border bg-background/60 p-4">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <div className="flex items-center justify-between pt-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
          <div className="flex items-center justify-between pt-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </div>
      </section>
    </main>
  );
}
