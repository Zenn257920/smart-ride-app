"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/shared/http";
import { fmtMMK } from "@/shared/format";
import { PAYMENT_PROVIDERS, type PaymentSetting } from "@/features/wallet/payment-settings";
import type { Topup, DriverRow, LedgerRow, FeeSummary } from "@/features/admin/types";
import { Reviews } from "@/features/admin/Reviews";
import { FeeReport, Ledger } from "@/features/admin/FinancialReports";

interface SettingDraft {
  accountNumber: string;
  accountName: string;
  enabled: boolean;
}

function emptyDraft(): SettingDraft {
  return { accountNumber: "", accountName: "", enabled: true };
}

// Admin sessions have a separate sign-in page. Each API route also checks access.
export default function AdminPage() {
  const router = useRouter();
  const [section, setSection] = useState("Overview");
  const [topups, setTopups] = useState<Topup[]>([]);
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [fees, setFees] = useState<FeeSummary | null>(null);
  const [settings, setSettings] = useState<PaymentSetting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, SettingDraft>>({});
  const [loading, setLoading] = useState(true);
  // True once we have decided this visitor is not an admin and sent
  // them to /admin/login: keeps the loading line up (instead of the
  // admin page shell) while the redirect happens.
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      // Raw fetch (not apiFetch) so the 401 for a signed-out visitor
      // can be told apart from a real load failure.
      const meRes = await fetch("/api/admin/me", { credentials: "include" });
      if (meRes.status === 401) {
        setRedirecting(true);
        router.replace("/admin/login");
        return;
      }
      const me = (await meRes.json().catch(() => null)) as {
        isAdmin?: boolean;
      } | null;
      if (!me?.isAdmin) {
        // Signed in, but not an admin: off to the admin sign-in page.
        // Loading stays on so neither admin content nor an error card
        // flashes while the redirect happens.
        setRedirecting(true);
        router.replace("/admin/login");
        return;
      }
      const [payments, driverList, transactions, accounts, feeSummary] = await Promise.all([
        apiFetch<{ topups?: Topup[] }>("/api/admin/topups"),
        apiFetch<{ drivers?: DriverRow[] }>("/api/admin/drivers"),
        apiFetch<{ transactions?: LedgerRow[] }>("/api/admin/ledger"),
        apiFetch<{ settings?: PaymentSetting[] }>("/api/admin/payment-settings"),
        apiFetch<FeeSummary>("/api/admin/fees"),
      ]);
      setTopups(payments.topups ?? []);
      setDrivers(driverList.drivers ?? []);
      setLedger(transactions.transactions ?? []);
      setFees(feeSummary);
      const loaded = accounts.settings ?? [];
      setSettings(loaded);
      setDrafts((prev) => {
        const next: Record<string, SettingDraft> = {};
        for (const p of PAYMENT_PROVIDERS) {
          const row = loaded.find((r) => r.provider === p);
          next[p] = prev[p] ?? (row
            ? { accountNumber: row.accountNumber, accountName: row.accountName, enabled: row.enabled }
            : emptyDraft());
        }
        return next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the admin section.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(
    key: string,
    fn: () => Promise<unknown>,
    okMsg: string,
  ) {
    setBusy(key);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(okMsg);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(null);
    }
  }

  async function saveSetting(provider: string) {
    const draft = drafts[provider] ?? emptyDraft();
    await act(
      `setting-${provider}`,
      () =>
        apiFetch("/api/admin/payment-settings", {
          method: "POST",
          body: JSON.stringify({
            provider,
            accountNumber: draft.accountNumber,
            accountName: draft.accountName,
            enabled: draft.enabled,
          }),
        }),
      `Receiving account for ${provider} saved.`,
    );
  }

  if (loading || redirecting) {
    return (
      <div className="page-wrap">
        <p className="text-sm text-forest/60 dark:text-mint/60">Loading admin…</p>
      </div>
    );
  }

  return (
    <div className="page-wrap sr-operations">
      <h1 className="page-title">Operations</h1>
      <nav className="sr-tabs" aria-label="Admin sections">
        {["Overview", "Reviews", "Ledger", "Payment settings"].map(name => (
          <button type="button" key={name} aria-pressed={name === section} onClick={() => setSection(name)}>{name}</button>
        ))}
      </nav>
      {section === "Overview" && (
        <div className="sr-metrics">
          <div className="sr-balance">App fee balance<strong>{fmtMMK(fees?.balance)}</strong></div>
          <button onClick={() => setSection("Reviews")}>Pending top-ups<strong>{topups.length}</strong></button>
          <button onClick={() => setSection("Reviews")}>Unverified drivers<strong>{drivers.filter(driver => !driver.verified).length}</strong></button>
        </div>
      )}

      {notice ? <p className="mt-4 rounded-[12px] bg-mint-soft px-3 py-2 text-sm dark:bg-[#1E1E1E]">{notice}</p> : null}
      {error ? <p role="alert" className="mt-4 rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}

      <section className="mt-6" hidden={section !== "Payment settings"}>
        <h2 className="text-lg font-medium">Payment settings</h2>
        <p className="section-sub">Receiving accounts users send their top-up money to. Until an account is saved here, that provider shows as unavailable in the wallet top-up flow. Disable a provider to take it offline without deleting its details.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {PAYMENT_PROVIDERS.map((p) => {
            const draft = drafts[p] ?? emptyDraft();
            const saved = settings.find((r) => r.provider === p);
            return (
              <div key={p} className="card">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{p}</p>
                  <span className="badge">{saved ? (saved.enabled ? "Enabled" : "Disabled") : "Not configured"}</span>
                </div>
                <label htmlFor={`acct-${p}`} className="label mt-3">Account number</label>
                <input
                  id={`acct-${p}`}
                  className="input"
                  type="text"
                  autoComplete="off"
                  value={draft.accountNumber}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [p]: { ...draft, accountNumber: e.target.value } }))}
                  placeholder="e.g. 09123456789"
                />
                <label htmlFor={`name-${p}`} className="label mt-3">Account name</label>
                <input
                  id={`name-${p}`}
                  className="input"
                  type="text"
                  autoComplete="off"
                  value={draft.accountName}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [p]: { ...draft, accountName: e.target.value } }))}
                  placeholder="e.g. Innovix SharedRide"
                />
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [p]: { ...draft, enabled: e.target.checked } }))}
                  />
                  Enabled — users can top up with {p}
                </label>
                <button
                  type="button"
                  className="btn-primary mt-4 w-full"
                  disabled={busy === `setting-${p}`}
                  onClick={() => saveSetting(p)}
                >
                  {busy === `setting-${p}` ? "Saving…" : saved ? "Save changes" : `Save ${p} account`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {section === "Overview" && <FeeReport fees={fees} />}
      {section === "Reviews" && (
        <Reviews topups={topups} drivers={drivers} busy={busy} act={act} />
      )}
      {section === "Ledger" && <Ledger ledger={ledger} />}
    </div>
  );
}
