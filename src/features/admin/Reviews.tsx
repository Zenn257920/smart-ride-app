"use client";

import { apiFetch } from "@/shared/http";
import { fmtMMK } from "@/shared/format";
import { proofImageSrc } from "@/features/wallet/payment-settings";
import { Check } from "lucide-react";
import type { Topup, DriverRow } from "./types";

interface ReviewsProps {
  topups: Topup[];
  drivers: DriverRow[];
  busy: string | null;
  act: (key: string, run: () => Promise<unknown>, message: string) => Promise<void>;
}

export function Reviews({ topups, drivers, busy, act }: ReviewsProps) {
  return (
    <>
      <section className="mt-6">
        <h2 className="text-lg font-medium">Pending top-ups ({topups.length})</h2>
        <p className="section-sub">Confirming a top-up credits the passenger&apos;s wallet exactly once. A confirmed top-up cannot be confirmed again.</p>
        {topups.length === 0 ? (
          <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">No pending top-ups.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {topups.map((t) => (
              <div key={t.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{fmtMMK(t.amount)}</p>
                    <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                      {t.userName ?? "Unknown user"} · {t.userEmail ?? t.userId}
                      {t.userPhone ? ` · ${t.userPhone}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">{t.description}</p>
                    {t.transactionId ? (
                      <p className="mt-1 text-sm">Transaction ID: <span className="font-mono font-medium">{t.transactionId}</span></p>
                    ) : null}
                    {t.proofImageBase64 && proofImageSrc(t.proofImageBase64) ? (
                      <a href={proofImageSrc(t.proofImageBase64) ?? undefined} target="_blank" rel="noreferrer" className="mt-2 block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={proofImageSrc(t.proofImageBase64) ?? undefined} alt="Receipt screenshot" className="max-h-40 w-full max-w-xs rounded-[12px] border border-forest/15 object-contain dark:border-mint/15" />
                        <span className="text-xs text-forest/60 underline dark:text-mint/60">Open full screenshot</span>
                      </a>
                    ) : null}
                    {t.createdAt ? <p className="mt-1 text-xs text-forest/50 dark:text-mint/50">{new Date(t.createdAt).toLocaleString()}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy === `confirm-${t.id}`}
                      onClick={() => act(`confirm-${t.id}`, () => apiFetch(`/api/admin/topups/${t.id}/confirm`, { method: "POST", body: JSON.stringify({}) }), `Top-up of ${fmtMMK(t.amount)} confirmed.`)}
                    >
                      {busy === `confirm-${t.id}` ? "Confirming…" : "Confirm"}
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={busy === `reject-${t.id}`}
                      onClick={() => act(`reject-${t.id}`, () => apiFetch(`/api/admin/topups/${t.id}/reject`, { method: "POST", body: JSON.stringify({}) }), "Top-up rejected.")}
                    >
                      {busy === `reject-${t.id}` ? "Rejecting…" : "Reject"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-6">
        <h2 className="text-lg font-medium">Drivers ({drivers.length})</h2>
        <p className="section-sub">Verify a driver after checking their licence/NRC. Unverified drivers see &ldquo;Not verified yet&rdquo;.</p>
        {drivers.length === 0 ? (
          <p className="mt-2 text-sm text-forest/60 dark:text-mint/60">No drivers registered yet.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {drivers.map((d) => (
              <div key={d.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{d.userName ?? "Unknown"} · {d.verified ? (<span className="inline-flex items-center gap-1"><Check aria-hidden className="h-4 w-4" />Verified</span>) : "Not verified"}</p>
                    <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                      {d.userEmail ?? d.userId}
                      {d.userPhone ? ` · ${d.userPhone}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-forest/70 dark:text-mint/70">
                      {d.carModel ?? "—"} {d.carPlate ? `· ${d.carPlate}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={d.verified ? "btn-outline" : "btn-primary"}
                    disabled={busy === `verify-${d.id}`}
                    onClick={() =>
                      act(
                        `verify-${d.id}`,
                        () => apiFetch(`/api/admin/drivers/${d.id}/verify`, { method: "POST", body: JSON.stringify({ verified: !d.verified }) }),
                        d.verified ? "Driver unverified." : "Driver verified.",
                      )
                    }
                  >
                    {busy === `verify-${d.id}` ? "Saving…" : d.verified ? "Unverify" : "Verify"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
