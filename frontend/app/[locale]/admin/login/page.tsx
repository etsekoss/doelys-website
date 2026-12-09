import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/admin/login-form";
import { AdminUnavailable } from "@/components/admin/unavailable";
import { getContent } from "@/content";
import { adminEn } from "@/content/admin-en";
import { adminFr } from "@/content/admin-fr";
import { getAdminSession } from "@/lib/admin-api";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await getContent();
  return { title: (locale === "fr" ? adminFr : adminEn).loginTitle };
}

export default async function AdminLoginPage() {
  const { locale } = await getContent();
  const texts = locale === "fr" ? adminFr : adminEn;
  let session;
  try {
    session = await getAdminSession();
  } catch {
    return <AdminUnavailable texts={texts} href={`/${locale}/admin/login`} />;
  }
  if (session) redirect(`/${locale}/admin`);
  return (
    <section className="admin-login admin-panel">
      <p className="admin-eyebrow">{texts.title}</p>
      <h1 className="section-title">{texts.loginTitle}</h1>
      <p className="admin-intro">{texts.loginText}</p>
      <AdminLoginForm locale={locale} texts={texts} />
    </section>
  );
}
