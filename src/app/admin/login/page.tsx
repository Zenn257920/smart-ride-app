"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, signOut, useSession } from "@/features/auth/auth-client";
import { apiFetch } from "@/shared/http";
import { useLanguage } from "@/shared/i18n/i18n";

// Keep all authentication failures indistinguishable on the admin sign-in form.
async function isAdminSession() {
  const session = await apiFetch<{ isAdmin?: boolean }>("/api/admin/me");
  return session.isAdmin === true;
}

export default function AdminLoginPage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  // Already signed in as an admin? Skip the form and go to /admin.
  // A signed-in non-admin stays on the form — signing in with admin
  // credentials below replaces their session.
  useEffect(() => {
    if (isPending) return;
    if (!session?.user) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    isAdminSession()
      .then((isAdmin) => {
        if (cancelled) return;
        if (isAdmin) router.replace("/admin");
        else setChecking(false);
      })
      .catch(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isPending, session, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await signIn.email({ email: email.trim(), password });
      if (res?.error) throw new Error(t("admin.genericError"));
      if (!(await isAdminSession())) {
        // Signed in fine, but not an admin: sign straight back out so
        // no non-admin session lingers from this page.
        await signOut();
        throw new Error(t("admin.genericError"));
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError(t("admin.genericError"));
    } finally {
      setLoading(false);
    }
  }

  if (checking) {
    return (
      <div className="sr-auth page-wrap max-w-md">
        <p className="text-sm text-forest/60 dark:text-mint/60">{t("admin.checking")}</p>
      </div>
    );
  }

  return (
    <div className="sr-auth page-wrap max-w-md">
      <div className="card">
        <h1 className="page-title">{t("admin.loginTitle")}</h1>
        <p className="section-sub">{t("admin.loginSub")}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email" className="label">{t("auth.email")}</label>
            <input
              id="admin-email"
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              required
              autoComplete="email"
            />
          </div>
          <div>
            <label htmlFor="admin-password" className="label">{t("auth.password")}</label>
            <input
              id="admin-password"
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("admin.passwordPh")}
              required
            />
          </div>
          {error ? (
            <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
            {loading ? t("auth.loggingIn") : t("admin.loginBtn")}
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-forest/70 dark:text-mint/70">
          {t("admin.normalLogin")}{" "}
          <Link href="/login" className="font-medium text-forest underline dark:text-mint">
            {t("auth.loginTitle")}
          </Link>
        </p>
      </div>
    </div>
  );
}
