"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/features/auth/auth-client";
import { MapPin } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";

/**
 * Slim footer. A taxi app has no link farm: the old 4-column footer
 * (Rides / Company / Help, with dead About us / Career / News links)
 * is gone. Logged-in users see no footer at all — the tab bar is the
 * navigation. Logged-out visitors get one slim line: copyright,
 * Yangon, and the Admin entry point.
 */
export default function Footer() {
  const pathname = usePathname();
  const { data: session, isPending } = useSession();
  const { t } = useLanguage();
  const user = session?.user;

  if (pathname?.startsWith("/admin")) return null;
  if (user || pathname === "/") return null;

  return (
    <footer className="border-t border-forest/10 bg-white dark:border-mint/10 dark:bg-[#0A0A0A]">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-forest/60 sm:px-6 dark:text-mint/60">
        <span>{t("footer.rights")}</span>
        <div className="flex flex-wrap gap-4">
          <Link href="/find-ride">{t("nav.findRide")}</Link>
          <Link href="/offer-ride">{t("nav.drive")}</Link>
          <Link href="/ride-requests">{t("nav.requests")}</Link>
        </div>
        <span className="flex items-center gap-3">
          {!isPending && !user ? (
            <Link href="/admin/login" className="hover:text-forest dark:hover:text-mint">
              {t("footer.admin")}
            </Link>
          ) : null}
          <span className="inline-flex items-center gap-1">
            <MapPin aria-hidden className="h-3.5 w-3.5" /> ရန်ကုန်မြို့
          </span>
        </span>
      </div>
    </footer>
  );
}
