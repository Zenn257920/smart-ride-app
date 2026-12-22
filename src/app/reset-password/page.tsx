"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/features/auth/auth-client";
import { useLanguage } from "@/shared/i18n/i18n";

export default function ResetPasswordPage() {
  const { t } = useLanguage();
  return (
    <div className="sr-auth page-wrap max-w-md">
      <Suspense
        fallback={
          <div className="card">
            <p className="section-sub">{t("auth.loading")}</p>
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  // useSearchParams() can return null (e.g. during static prerender),
  // so guard both reads — Vercel's build type-check rejects the
  // unguarded `.get()` calls even though local tsc let them through.
  const token = searchParams?.get("token") ?? "";
  const linkError = searchParams?.get("error");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(
    linkError ? t("auth.invalidLink") : "",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasToken = token.length > 0 && !linkError;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Note: this app's minPasswordLength is 6, but the reset form
    // keeps the expense tracker's 8-character minimum for consistency.
    if (newPassword.length < 8) {
      setError(t("auth.pwTooShort"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("auth.pwMismatch"));
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      const result = await authClient.resetPassword({
        newPassword,
        token,
      });
      if (result.error) {
        setError(
          result.error.message ?? t("auth.resetFail"),
        );
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError(t("auth.connectFail"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="card">
      <h1 className="page-title">{t("auth.resetTitle")}</h1>
      <p className="section-sub">
        {t("auth.resetSub")}
      </p>
      {!hasToken ? (
        <div className="mt-6 space-y-4">
          {error ? (
            <p
              role="alert"
              className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
            >
              {error}
            </p>
          ) : null}
          <Link
            href="/forgot-password"
            className="btn-primary block w-full text-center py-3.5 text-base"
          >
            {t("auth.requestNew")}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-new-password" className="label">
              {t("auth.newPassword")}
            </label>
            <input
              id="reset-new-password"
              className="input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder={t("auth.newPasswordPh")}
              required
              minLength={8}
            />
            <p className="mt-1 text-xs text-forest/70 dark:text-mint/70">
              {t("auth.minChars")}
            </p>
          </div>
          <div>
            <label htmlFor="reset-confirm-password" className="label">
              {t("auth.confirmPassword")}
            </label>
            <input
              id="reset-confirm-password"
              className="input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              placeholder={t("auth.confirmPasswordPh")}
              required
              minLength={8}
            />
          </div>
          {error ? (
            <p
              role="alert"
              className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
            >
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary w-full py-3.5 text-base"
          >
            {isSubmitting ? t("auth.resetting") : t("auth.changePw")}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-forest/70 dark:text-mint/70">
        <Link
          href="/login"
          className="font-medium text-forest underline dark:text-mint"
        >
          {t("auth.backToLogin")}
        </Link>
      </p>
    </div>
  );
}
