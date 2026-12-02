import { requireAdminOnServer } from "@/lib/admin-server";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Enforcing the gate above loading.tsx ensures non-admins receive HTTP 404 instead of a streamed 200.
  await requireAdminOnServer();
  return children;
}
