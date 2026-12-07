import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdminLoginForm } from "@/app/admin/AuthForms";
import { ContentPage, knownContentRoute } from "@/components/content";
import { hasAdminSession, isAdminBootstrapAvailable, isAdminEntrySlug } from "@/lib/admin-entry";
import { getPublishedPage } from "@/lib/catalog";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (isAdminEntrySlug(slug))
    return { title: "Вход администратора", robots: { index: false, follow: false }, referrer: "no-referrer" };
  return {};
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (slug === "vakansii") notFound();
  if (isAdminEntrySlug(slug)) {
    if (await hasAdminSession()) redirect(`/${slug}/admin`);
    const available = await isAdminBootstrapAvailable();
    return <AdminLoginForm successUrl={`/${slug}/admin`} registrationUrl={available ? `/${slug}/register` : undefined} />;
  }
  const content = await getPublishedPage(slug);
  // Known pages keep their existing layouts and fallback copy. Other root
  // slugs resolve only when an active page was created in the admin.
  if (!knownContentRoute(slug) && !content) notFound();
  return <ContentPage slug={slug} content={content} />;
}
