import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminClient } from "@/app/admin/AdminClient";
import { hasAdminSession, isAdminEntrySlug } from "@/lib/admin-entry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Панель администратора",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AdminPanelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isAdminEntrySlug(slug)) notFound();
  if (!(await hasAdminSession())) redirect(`/${slug}`);
  return <AdminClient />;
}
