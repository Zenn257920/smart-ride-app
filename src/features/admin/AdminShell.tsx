"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "@/features/auth/auth-client";
import ThemeToggle from "@/shared/layout/ThemeToggle";
import NotificationsBell from "@/features/notifications/NotificationsBell";
import { useLanguage } from "@/shared/i18n/i18n";

export default function AdminShell() {
  const { t } = useLanguage();
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user;
  const router = useRouter();

  if (!pathname?.startsWith("/admin")) return null;

  async function handleLogout() {
    await signOut();
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <header className="sr-header sr-admin">
      <div className="flex items-center gap-3">
        <Link href="/admin" className="flex min-w-0 items-center gap-2.5">
          <span className="sr-brand">SharedRide</span>
        </Link>
        <Link href="/admin" className="sr-admin-link">
          Admin
        </Link>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <ThemeToggle />
        {user ? <NotificationsBell /> : null}
        {user ? (
          <button type="button" onClick={handleLogout} className="sr-login">
            {t("nav.logout")}
          </button>
        ) : null}
      </div>
    </header>
  );
}
