"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("အီးမေးလ် လိပ်စာ မှန်အောင် ရိုက်ထည့်ပါ။");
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
          result.error.message ?? "Reset link ပို့၍ မရပါ။ ထပ်ကြိုးစားကြည့်ပါ။",
        );
        return;
      }
      setIsSent(true);
    } catch {
      setError("ချိတ်ဆက်၍ မရပါ။ ထပ်ကြိုးစားကြည့်ပါ။");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="page-wrap max-w-md">
      <div className="card">
        <h1 className="page-title">စကားဝှက် မေ့သွားလား?</h1>
        <p className="section-sub">
          {isSent
            ? `If an account exists for ${email.trim()}, a password reset link is on its way.`
            : "အကောင့်အီးမေးလ်ကို ရိုက်ထည့်ပါ — စကားဝှက်အသစ်ရွေးဖို့ လင့်ခ်ပို့ပေးပါမယ်။"}
        </p>
        {isSent ? (
          <p className="mt-6 text-sm text-forest/70 dark:text-mint/70">
            The link expires in 1 hour. Didn&apos;t get the email? Check
            your spam folder, or try again.
          </p>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="label">
                အီးမေးလ်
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
              className="btn-primary w-full"
            >
              {isSubmitting ? "ပို့နေသည်…" : "Reset link ပို့မယ်"}
            </button>
          </form>
        )}
        <p className="mt-4 text-center text-sm text-forest/70 dark:text-mint/70">
          စကားဝှက် မှတ်မိပြီလား?{" "}
          <Link
            href="/login"
            className="font-medium text-forest underline dark:text-mint"
          >
            အကောင့်ဝင်ပါ
          </Link>
        </p>
      </div>
    </div>
  );
}
