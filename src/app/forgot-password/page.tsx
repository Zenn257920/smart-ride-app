"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/features/auth/auth-client";
import { useLanguage } from "@/shared/i18n/i18n";

export default function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError(t("auth.invalidEmail"));
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      // The reset link points at /reset-password; Better Auth appends
      // the token when it redirects there from the email link.
      const result = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        setError(
          result.error.message ?? t("auth.sendFail"),
        );
        return;
      }
      setIsSent(true);
    } catch {
      setError(t("auth.connectFail"));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="sr-auth page-wrap max-w-md">
      <div className="card">
        <h1 className="page-title">{t("auth.forgotTitle")}</h1>
        <p className="section-sub">
          {isSent
            ? t("auth.forgotSentSub", { email: email.trim() })
            : t("auth.forgotSub")}
        </p>
        {isSent ? (
          <p className="mt-6 text-sm text-forest/70 dark:text-mint/70">
            {t("auth.forgotSentNote")}
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="label">
                {t("auth.email")}
              </label>
              <input
                id="forgot-email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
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
              {isSubmitting ? t("auth.sending") : t("auth.sendLink")}
            </button>
          </form>
        )}
        <p className="mt-4 text-center text-sm text-forest/70 dark:text-mint/70">
          {t("auth.remembered")}{" "}
          <Link
            href="/login"
            className="font-medium text-forest underline dark:text-mint"
          >
            {t("auth.loginTitle")}
          </Link>
        </p>
      </div>
    </div>
  );
}
