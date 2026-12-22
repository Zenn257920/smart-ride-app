"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { normalizePhone } from "@/features/auth/phone";
import { Car, Users, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";

type Step = "email" | "otp" | "details";

const RESEND_COOLDOWN_SEC = 60;

export default function RegisterPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [verifiedToken, setVerifiedToken] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // One account = one role, chosen once at signup and never changed.
  // A person who wants both roles registers two accounts with two
  // emails. Passenger is the default.
  const [role, setRole] = useState<"passenger" | "driver">("passenger");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Resend cooldown countdown (60s after each send).
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function postJson(path: string, payload: unknown) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as {
      error?: string;
      attemptsLeft?: number;
      token?: string;
      ok?: boolean;
    } | null;
    if (!res.ok) {
      throw new Error(data?.error || t("reg.tryAgain"));
    }
    return data ?? {};
  }

  async function sendOtp(e?: React.FormEvent) {
    e?.preventDefault();
    setError("");
    setInfo("");
    const trimmed = email.trim();
    if (!trimmed) {
      setError(t("reg.enterEmail"));
      return;
    }
    setLoading(true);
    try {
      await postJson("/api/auth/otp/send", { email: trimmed });
      setInfo(t("reg.codeSent"));
      setStep("otp");
      setCooldown(RESEND_COOLDOWN_SEC);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("reg.codeSendFail"));
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    if (!/^\d{6}$/.test(otp.trim())) {
      setError(t("reg.otpInvalid"));
      return;
    }
    setLoading(true);
    try {
      const data = await postJson("/api/auth/otp/verify", {
        email: email.trim(),
        otp: otp.trim(),
      });
      if (!data.token) throw new Error(t("reg.noToken"));
      setVerifiedToken(data.token);
      setStep("details");
    } catch (err) {
      setError(err instanceof Error ? err.message : t("reg.wrongCode"));
    } finally {
      setLoading(false);
    }
  }

  async function completeSignup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 6) {
      setError(t("reg.pwTooShort"));
      return;
    }
    if (password !== confirm) {
      setError(t("reg.pwMismatch"));
      return;
    }
    setLoading(true);
    try {
      await postJson("/api/auth/otp/complete-signup", {
        email: email.trim(),
        token: verifiedToken,
        name: name.trim(),
        phone: normalizePhone(phone),
        password,
        role,
      });
      // Drivers complete their vehicle profile next; passengers go
      // straight to their dashboard.
      router.push(role === "driver" ? "/driver/register" : "/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("reg.signupFail"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="sr-auth page-wrap max-w-md">
      <div className="card">
        <h1 className="page-title">{t("reg.title")}</h1>
        <p className="section-sub">{t("reg.sub")}</p>

        {/* Step indicator */}
        <ol className="mt-5 flex items-center gap-2 text-xs">
          {(
            [
              ["email", t("reg.step1")],
              ["otp", t("reg.step2")],
              ["details", t("reg.step3")],
            ] as [Step, string][]
          ).map(([key, label]) => (
            <li
              key={key}
              className={`rounded-full px-3 py-1 font-medium ${
                step === key
                  ? "bg-forest text-mint dark:bg-mint dark:text-forest"
                  : "bg-mint text-forest dark:bg-[#1E1E1E] dark:text-mint"
              }`}
            >
              {label}
            </li>
          ))}
        </ol>

        {step === "email" && (
          <form onSubmit={sendOtp} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="label">{t("auth.email")}</label>
              <input
                id="email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoComplete="email"
              />
            </div>
            <p className="text-sm text-forest/70 dark:text-mint/70">
              {t("reg.emailHint")}
            </p>
            {info ? <p className="rounded-[12px] bg-mint px-3 py-2 text-sm text-forest">{info}</p> : null}
            {error ? <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
              {loading ? t("reg.sendingCode") : t("reg.sendCode")}
            </button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={verifyOtp} className="mt-6 space-y-4">
            <p className="text-sm text-forest/70 dark:text-mint/70">
              {t("reg.otpSentTo", { email: email.trim() })}
            </p>
            <div>
              <label htmlFor="otp" className="label">{t("reg.otpLabel")}</label>
              <input
                id="otp"
                className="input text-center text-2xl tracking-[0.5em]"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                required
                maxLength={6}
              />
            </div>
            {info ? <p className="rounded-[12px] bg-mint px-3 py-2 text-sm text-forest">{info}</p> : null}
            {error ? <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
              {loading ? t("reg.verifying") : t("reg.verifyBtn")}
            </button>
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setError("");
                  setInfo("");
                }}
                className="font-medium text-forest underline dark:text-mint"
              >
                {t("reg.changeEmail")}
              </button>
              <button
                type="button"
                disabled={loading || cooldown > 0}
                onClick={() => sendOtp()}
                className="font-medium text-forest underline disabled:opacity-50 dark:text-mint"
              >
                {cooldown > 0 ? t("reg.resendIn", { n: cooldown }) : t("reg.resend")}
              </button>
            </div>
          </form>
        )}

        {step === "details" && (
          <form onSubmit={completeSignup} className="mt-6 space-y-4">
            <p className="rounded-[12px] bg-mint px-3 py-2 text-sm text-forest">
              {t("reg.verifiedNote")}
            </p>
            <div>
              <label htmlFor="name" className="label">{t("reg.fullName")}</label>
              <input id="name" className="input" type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("reg.fullNamePh")} required />
            </div>
            <div>
              <label htmlFor="phone" className="label">{t("reg.phone")}</label>
              <input id="phone" className="input" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09xxxxxxxxx" required />
            </div>
            <div>
              <span className="label">{t("reg.accountType")}</span>
              <div className="grid grid-cols-2 gap-3" role="group" aria-label={t("reg.accountType")}>
                {(
                  [
                    ["passenger", Users, t("reg.passenger"), t("reg.passengerDesc")],
                    ["driver", Car, t("reg.driver"), t("reg.driverDesc")],
                  ] as ["passenger" | "driver", LucideIcon, string, string][]
                ).map(([value, icon, label, desc]) => {
                  const Icon = icon;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRole(value)}
                      aria-pressed={role === value}
                      className={`rounded-[16px] border-2 p-3 text-left transition-colors ${
                        role === value
                          ? "border-forest bg-mint-soft dark:border-mint dark:bg-[#1E1E1E]"
                          : "border-forest/15 bg-white hover:border-forest/40 dark:border-mint/15 dark:bg-[#141414]"
                      }`}
                    >
                      <Icon aria-hidden className="h-6 w-6 text-forest dark:text-mint" />
                      <span className="mt-1 block font-medium text-forest dark:text-mint">{label}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-forest/70 dark:text-mint/70">{desc}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-forest/60 dark:text-mint/60">
                {t("reg.typeNote")}
              </p>
            </div>
            <div>
              <label htmlFor="password" className="label">{t("auth.password")}</label>
              <input id="password" className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t("reg.pwMin")} required minLength={6} />
            </div>
            <div>
              <label htmlFor="confirmPassword" className="label">{t("auth.confirmPassword")}</label>
              <input id="confirmPassword" className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t("reg.confirmPwPh")} required />
            </div>
            {error ? <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">
              {loading ? t("reg.creating") : t("reg.signupBtn")}
            </button>
          </form>
        )}

        <p className="mt-4 text-center text-sm text-forest/70 dark:text-mint/70">
          {t("reg.hasAccount")} <Link href="/login" className="font-medium text-forest underline dark:text-mint">{t("auth.loginTitle")}</Link>
        </p>
      </div>
    </div>
  );
}
