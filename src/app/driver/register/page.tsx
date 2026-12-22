"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AuthGuard from "@/features/auth/AuthGuard";
import RoleGuard from "@/features/auth/RoleGuard";
import { apiFetch } from "@/shared/http";
import { useLanguage } from "@/shared/i18n/i18n";

export default function DriverRegisterPage() {
  const { t } = useLanguage();
  return (
    <AuthGuard>
      <RoleGuard
        allow={["driver"]}
        message={t("dreg.roleMsg")}
        action={
          <Link href="/register" className="btn-primary">
            {t("dreg.newAccount")}
          </Link>
        }
      >
        <DriverRegisterInner />
      </RoleGuard>
    </AuthGuard>
  );
}

function DriverRegisterInner() {
  const router = useRouter();
  const { t } = useLanguage();
  const [licenseNumber, setLicenseNumber] = useState("");
  const [nrcNumber, setNrcNumber] = useState("");
  const [carModel, setCarModel] = useState("");
  const [carPlate, setCarPlate] = useState("");
  const [carColor, setCarColor] = useState("");
  const [carYear, setCarYear] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await apiFetch("/api/driver/register", {
        method: "POST",
        body: JSON.stringify({
          licenseNumber,
          nrcNumber,
          carModel,
          carPlate,
          carColor,
          carYear: Number(carYear),
        }),
      });
      router.push("/offer-ride");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("dreg.fail"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="sr-auth page-wrap max-w-xl">
      <div className="card">
        <h1 className="page-title">{t("dreg.title")}</h1>
        <p className="section-sub">{t("dreg.sub")}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="licenseNumber" className="label">{t("dreg.licence")}</label>
              <input id="licenseNumber" className="input" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} placeholder={t("dreg.licencePh")} required />
            </div>
            <div>
              <label htmlFor="nrcNumber" className="label">{t("dreg.nrc")}</label>
              <input id="nrcNumber" className="input" value={nrcNumber} onChange={(e) => setNrcNumber(e.target.value)} placeholder={t("dreg.nrcPh")} required />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="carModel" className="label">{t("offer.carModel")}</label>
              <input id="carModel" className="input" value={carModel} onChange={(e) => setCarModel(e.target.value)} placeholder={t("offer.carModelPh")} required />
            </div>
            <div>
              <label htmlFor="carPlate" className="label">{t("offer.carPlate")}</label>
              <input id="carPlate" className="input" value={carPlate} onChange={(e) => setCarPlate(e.target.value)} placeholder={t("offer.carPlatePh")} required />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="carColor" className="label">{t("dreg.color")}</label>
              <input id="carColor" className="input" value={carColor} onChange={(e) => setCarColor(e.target.value)} placeholder={t("dreg.colorPh")} required />
            </div>
            <div>
              <label htmlFor="carYear" className="label">{t("dreg.year")}</label>
              <input id="carYear" className="input" type="number" min={1990} max={2027} value={carYear} onChange={(e) => setCarYear(e.target.value)} placeholder={t("dreg.yearPh")} required />
            </div>
          </div>
          {error ? <p role="alert" className="rounded-[12px] bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{error}</p> : null}
          <button type="submit" disabled={loading} className="btn-primary w-full py-3.5 text-base">{loading ? t("dreg.registering") : t("dreg.submit")}</button>
        </form>
      </div>
    </div>
  );
}
