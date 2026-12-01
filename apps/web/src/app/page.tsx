import { getHealthReady } from "@/lib/api";
import { PageClient } from "./PageClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const health = await getHealthReady();
  return <PageClient health={health} />;
}
