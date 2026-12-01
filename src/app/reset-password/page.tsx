"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordPage() {
  return (
    <div className="page-wrap max-w-md">
      <Suspense
        fallback={
          <div className="card">
            <p className="section-sub">ဖွင့်နေသည်…</p>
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
  // useSearchParams() can return null (e.g. during static prerender),
  // so guard both reads — Vercel's build type-check rejects the
  // unguarded `.get()` calls even though local tsc let them through.
  const token = searchParams?.get("token") ?? "";
  const linkError = searchParams?.get("error");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(
    linkError ? "This reset link is invalid or has expired." : "",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasToken = token.length > 0 && !linkError;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Note: this app's minPasswordLength is 6, but the reset form
    // keeps the expense tracker's 8-character minimum for consistency.
    if (newPassword.length < 8) {
      setError("စကားဝှက်အသစ်မှာ အနည်းဆုံး စာလုံး ၈ လုံး ရှိရပါမယ်။");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("စကားဝှက်နှစ်ခု မတူပါ။ ထပ်စစ်ကြည့်ပါ။");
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
          result.error.message ??
            "စကားဝှက် ပြန်သတ်မှတ်၍ မရပါ။ လင့်ခ် သက်တမ်းကုန်သွားတာ ဖြစ်နိုင်ပါတယ်။",
        );
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError("ချိတ်ဆက်၍ မရပါ။ ထပ်ကြိုးစားကြည့်ပါ။");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="card">
      <h1 className="page-title">စကားဝှက်အသစ် ရွေးပါ</h1>
      <p className="section-sub">
        သင့်အကောင့်အတွက် စကားဝှက်အသစ်ကို ရွေးပါ။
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
            className="btn-primary block w-full text-center"
          >
            Request a new reset link
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-new-password" className="label">
              စကားဝှက်အသစ်
            </label>
            <input
              id="reset-new-password"
              className="input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="စကားဝှက်အသစ်"
              required
              minLength={8}
            />
            <p className="mt-1 text-xs text-forest/70 dark:text-mint/70">
              အနည်းဆုံး စာလုံး ၈ လုံး
            </p>
          </div>
          <div>
            <label htmlFor="reset-confirm-password" className="label">
              စကားဝှက်အသစ် အတည်ပြုပါ
            </label>
            <input
              id="reset-confirm-password"
              className="input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              placeholder="စကားဝှက်အသစ် ထပ်ရိုက်ပါ"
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
            className="btn-primary w-full"
          >
            {isSubmitting ? "ပြောင်းနေသည်…" : "စကားဝှက် ပြောင်းမယ်"}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-forest/70 dark:text-mint/70">
        <Link
          href="/login"
          className="font-medium text-forest underline dark:text-mint"
        >
          အကောင့်ဝင်ရန် ပြန်သွားမယ်
        </Link>
      </p>
    </div>
  );
}
