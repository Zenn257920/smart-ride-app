"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "@/features/auth/auth-client";
import ThemeToggle from "./ThemeToggle";
import NotificationsBell from "@/features/notifications/NotificationsBell";
import { LanguageToggle, useLanguage } from "@/shared/i18n/i18n";

import {
  CarFront,
  Tickets,
  Wallet,
  ChevronDown,
  LogOut,
  LayoutDashboard,
  UsersRound,
  Route,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { useRef } from "react";

type Destination = { href: string; label: string; icon: LucideIcon; menu?: boolean };

const PASSENGER_LINKS: Destination[] = [
  { href: "/dashboard", label: "nav.dashboard", icon: LayoutDashboard, menu: true },
  { href: "/find-ride", label: "find.title", icon: CarFront },
  { href: "/ride-requests", label: "nav.requests", icon: UsersRound, menu: true },
  { href: "/my-rides", label: "rides.title", icon: Tickets },
  { href: "/wallet", label: "nav.wallet", icon: Wallet },
];
const DRIVER_LINKS: Destination[] = [
  { href: "/dashboard", label: "nav.dashboard", icon: LayoutDashboard, menu: true },
  { href: "/offer-ride", label: "offer.title", icon: CarFront, menu: true },
  { href: "/driver/dashboard", label: "bottom.request", icon: Route },
  { href: "/my-rides", label: "rides.title", icon: Tickets },
  { href: "/wallet", label: "nav.wallet", icon: Wallet },
];
const PUBLIC_LINKS: Destination[] = [
  { href: "/", label: "find.title", icon: CarFront },
  { href: "/my-rides", label: "rides.title", icon: Tickets },
  { href: "/wallet", label: "nav.wallet", icon: Wallet },
  { href: "/register", label: "reg.title", icon: UsersRound, menu: true },
  { href: "/admin/login", label: "nav.admin", icon: ShieldCheck, menu: true },
];

export function mainLinks(driver: boolean, signedIn: boolean) {
  return !signedIn ? PUBLIC_LINKS : driver ? DRIVER_LINKS : PASSENGER_LINKS;
}

export function Destinations({ links }: { links: Destination[] }) {
  const pathname = usePathname();
  const { t } = useLanguage();
  return links.map(({ href, label, icon: Icon }) => (
    <Link key={href} href={href} aria-current={pathname === href || (pathname === "/" && href === "/find-ride") ? "page" : undefined}>
      <Icon size={21} aria-hidden />
      {t(label)}
    </Link>
  ));
}

export default function Nav() {
  const { data: session } = useSession();
  const user = session?.user as { name?: string; user_type?: string } | undefined;
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLanguage();
  const [isAdmin, setIsAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const driver = user?.user_type === "driver";
  const links = mainLinks(driver, !!user);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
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

  if (pathname?.startsWith("/admin")) return null;

  async function handleSignOut() {
    await signOut();
    setOpen(false);
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sr-header">
      <Link href="/" className="sr-brand">
        SharedRide
      </Link>
      {isAdmin ? (
        <Link href="/admin" className="sr-admin-link">
          {t("nav.admin")}
        </Link>
      ) : (
        <nav className="sr-nav hidden md:flex" aria-label="Main">
          <Destinations links={links.filter((item) => !item.menu)} />
        </nav>
      )}
      <div className="sr-actions">
        {user ? (
          <NotificationsBell />
        ) : (
          <Link className="sr-login" href="/login">
            {t("nav.login")}
          </Link>
        )}
        <div ref={menu}>
          <button
            type="button"
            className="sr-account"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-label={user?.name || t("nav.language")}
          >
            <span>{isAdmin ? t("nav.admin") : user ? t(driver ? "reg.driver" : "reg.passenger") : t("nav.language")}</span>
            <ChevronDown size={16} aria-hidden />
            <span className="sr-avatar" aria-hidden />
          </button>
          {open && (
            <div
              className="sr-dropdown"
              onClick={(e) => {
                if ((e.target as Element).closest("a")) setOpen(false);
              }}
            >
              {user && <strong>{user.name}</strong>}
              {!isAdmin && <Destinations links={links.filter((item) => item.menu)} />}
              <div className="flex justify-between items-center">
                <LanguageToggle />
                <ThemeToggle />
              </div>
              {user && (
                <button type="button" onClick={handleSignOut}>
                  <LogOut size={18} />
                  {t("nav.logout")}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
