import { notFound } from "next/navigation";
import { PageClient } from "./PageClient";

export const dynamic = "force-dynamic";

export default function DesignPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <PageClient />;
}
