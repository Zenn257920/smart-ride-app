"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "@/lib/auth-client";
import ThemeToggle from "@/components/ThemeToggle";
import NotificationsBell from "@/components/NotificationsBell";
import { LanguageToggle, useLanguage } from "@/lib/i18n";
import { apiFetch, fmtMMK } from "@/lib/api";
import { Wallet } from "lucide-react";

/**
 * Slim app header. The old header carried five text links that
 * duplicated the bottom tab bar — a website pattern, not an app one.
 * The tab bar (BottomNav) is now the navigation on every screen size,
 * so the header holds only identity and quick actions: logo, wallet
 * balance, language toggle, theme, notifications, user, logout — plus
 * a visible Admin button next to Login for logged-out visitors
 * (the admin entry point used to be a tiny footer link only).
 */
export default function Nav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const user = session?.user as { name?: string; user_type?: string } | undefined;
  const router = useRouter();
  const { t } = useLanguage();
  // D2: admin link is shown only when /api/admin/me says so (DB row).
  // The link is only a hint — /admin and every /api/admin/* route
  // enforce the flag server-side regardless.
  const [isAdmin, setIsAdmin] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setBalance(null);
      return;
    }
    let cancelled = false;
    fetch("/api/admin/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled) setIsAdmin(d?.isAdmin === true);
      })
      .catch(() => {
        /* non-admin / offline — link stays hidden */
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || isAdmin) {
      setBalance(null);
      return;
    }
    let cancelled = false;
    apiFetch<{ balance?: number; data?: { balance?: number } }>("/api/wallet/balance")
      .then((b) => {
        if (!cancelled) setBalance(typeof b.balance === "number" ? b.balance : b.data?.balance ?? null);
      })
      .catch(() => {
        /* balance pill stays hidden on failure */
      });
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin]);

  async function handleSignOut() {
    await signOut();
    router.push("/login");
    router.refresh();
  }

  // Admin pages have their own shell (AdminShell) — no user nav there.
  // usePathname works during SSR, so the server HTML already omits it.
  if (pathname?.startsWith("/admin")) return null;

  return (
    <header className="sticky top-0 z-40 bg-forest">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="SharedRide logo" className="h-9 w-9 shrink-0 rounded-lg object-contain" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-medium text-white">Innovix SharedRide</span>
            <span className="block text-[11px] text-mint/80">{t("nav.tagline")}</span>
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-1.5">
          <LanguageToggle />
          <ThemeToggle />
          {user && !isAdmin ? (
            <Link
              href="/wallet"
              className="hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 text-sm font-medium text-mint transition-colors hover:bg-white/20 hover:text-white sm:inline-flex"
            >
              <Wallet aria-hidden className="h-4 w-4" />
              {balance != null ? fmtMMK(balance) : "…"}
            </Link>
          ) : null}
          {user ? <NotificationsBell /> : null}
          {isAdmin ? (
            <Link href="/admin" className="rounded-full px-3 py-2 text-sm text-mint transition-colors hover:bg-white/10 hover:text-white">
              {t("nav.admin")}
            </Link>
          ) : null}
          {user ? (
            <div className="hidden items-center gap-2 lg:flex">
              <Link href="/dashboard" className="block max-w-[120px] truncate rounded-full bg-mint px-4 py-2 text-sm font-medium text-forest transition-colors hover:bg-mint-deep lg:max-w-[160px]">
                {user.name ?? t("nav.dashboard")}
              </Link>
              <button type="button" onClick={handleSignOut} className="rounded-full px-3 py-2 text-sm text-mint/90 hover:bg-white/10 hover:text-white">
                {t("nav.logout")}
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5">
              <Link href="/admin/login" className="rounded-full border border-white/30 px-3 py-2 text-sm font-medium text-mint transition-colors hover:bg-white/10 hover:text-white">
                {t("nav.admin")}
              </Link>
              <Link href="/login" className="rounded-full bg-mint px-4 py-2 text-sm font-medium text-forest transition-colors hover:bg-mint-deep">
                {t("nav.login")}
              </Link>
            </div>
          )}
          {/* Mobile logout: the hamburger is gone, and the full user chip
              only shows at sm+. On phones the logout is this icon button;
              the Dashboard (bottom nav) shows the user's name. */}
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="flex h-8 w-8 items-center justify-center rounded-full text-mint/80 hover:bg-white/10 hover:text-mint lg:hidden"
              aria-label={t("nav.logout")}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
