"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import { Destinations, mainLinks } from "@/components/Nav";

export default function BottomNav() {
  const pathname = usePathname();
  const { data: session } = useSession();

  const user = session?.user as { user_type?: string } | undefined;
  // Admin accounts get no rider/driver tab bar — the admin panel is
  // their whole interface. Same /api/admin/me check as Nav.
  const [isAdmin, setIsAdmin] = useState(false);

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
        /* non-admin / offline — tab bar stays */
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!pathname) return null;
  if (["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname)) return null;
  // Admin pages have their own shell (AdminShell) — no bottom tab bar
  // there, including /admin/login when logged out (the isAdmin check
  // below only covers signed-in admins).
  if (pathname.startsWith("/admin")) return null;
  if (isAdmin) return null;
  const links = mainLinks(user?.user_type === "driver", !!user);
  return (
    <nav className="sr-nav sr-mobile md:hidden" aria-label="Bottom">
      <Destinations links={links.filter(item => !item.menu)} />
    </nav>
  );
}
