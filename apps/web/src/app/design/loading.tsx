import { Skeleton } from "@/components/ui/skeleton";

export default function DesignLoading() {
  return (
    <main
      className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8"
      aria-busy="true"
    >
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Skeleton className="h-56 rounded-xl md:col-span-2" />
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    </main>
  );
}
