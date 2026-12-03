import { Skeleton } from "@/components/ui/skeleton";

export default function DeckEditorLoading() {
  return (
    <div className="min-h-dvh bg-background">
      <div className="border-b border-border bg-background/95">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center justify-between px-4">
          <Skeleton className="h-4 w-20" />
          <div className="flex gap-2">
            <Skeleton className="h-7 w-12 rounded-full" />
            <Skeleton className="h-7 w-14 rounded-full" />
          </div>
        </div>
      </div>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6">
        <Skeleton className="h-5 w-32" />
        <div className="space-y-2 rounded-xl border border-border bg-card p-5">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-4/5" />
          <div className="flex gap-2 pt-2">
            <Skeleton className="h-11 w-32 rounded-md" />
            <Skeleton className="h-11 w-28 rounded-md" />
          </div>
        </div>
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </main>
    </div>
  );
}
