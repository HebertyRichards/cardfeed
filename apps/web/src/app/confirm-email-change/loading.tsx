import { Skeleton } from "@/components/ui/skeleton";

export default function ConfirmEmailChangeLoading() {
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-8 sm:px-6"
      aria-busy="true"
    >
      <section className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-56" />
        </div>
        <Skeleton className="mt-6 h-14 w-full rounded-lg" />
      </section>
    </main>
  );
}
