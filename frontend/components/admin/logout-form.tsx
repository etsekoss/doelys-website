import type { AdminContent } from "@/content/admin-fr";
import type { Locale } from "@/lib/locales";

export function AdminLogoutForm({ locale, csrf, texts }: {
  locale: Locale; csrf: string; texts: AdminContent;
}) {
  return (
    <form className="admin-session-actions" method="post" action={`/${locale}/admin/logout`}>
      <input type="hidden" name="csrf" value={csrf} />
      <button className="button admin-primary" type="submit" name="all" value="false">
        {texts.logout}
      </button>
      <button className="button admin-secondary" type="submit" name="all" value="true">
        {texts.logoutAll}
      </button>
    </form>
  );
}
