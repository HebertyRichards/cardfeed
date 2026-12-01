import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { verifyRequestOrigin } from "@/lib/csrf";
import { createTRPCContext } from "@/server/trpc/context";
import { appRouter } from "@/server/trpc/root";

function handleTrpc(req: Request) {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: ({ resHeaders }) =>
      createTRPCContext({ headers: req.headers, resHeaders }),
  });
}

export function GET(req: Request) {
  return handleTrpc(req);
}

export function POST(req: Request) {
  const originCheck = verifyRequestOrigin(req.headers);
  if (!originCheck.ok) {
    return new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  return handleTrpc(req);
}
