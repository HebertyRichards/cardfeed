import {
  defaultShouldDehydrateQuery,
  QueryCache,
  QueryClient,
} from "@tanstack/react-query";

function isUnauthorizedTrpcError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("data" in error)) {
    return false;
  }
  const data = (error as { data: unknown }).data;
  if (typeof data !== "object" || data === null || !("code" in data)) {
    return false;
  }
  return (data as { code: unknown }).code === "UNAUTHORIZED";
}

export function makeQueryClient() {
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (typeof window !== "undefined" && isUnauthorizedTrpcError(error)) {
          queryClient.clear();
        }
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
      },
      dehydrate: {
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
    },
  });

  return queryClient;
}
