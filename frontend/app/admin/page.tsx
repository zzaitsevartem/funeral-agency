import type { Metadata } from "next";
import { AdminClient } from "./AdminClient";
import { AdminLoginForm } from "./AuthForms";
import { hasAdminSession } from "@/lib/admin-entry";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AdminPage() {
  if (process.env.ADMIN_ENTRY_SLUG) notFound();
  if (!(await hasAdminSession())) return <AdminLoginForm />;
  return <AdminClient />;
}
