import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminJoinForm } from "@/app/admin/AuthForms";
import { isAdminEntrySlug } from "@/lib/admin-entry";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Приглашение администратора",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function AdminJoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isAdminEntrySlug(slug)) notFound();
  return <AdminJoinForm slug={slug} />;
}
