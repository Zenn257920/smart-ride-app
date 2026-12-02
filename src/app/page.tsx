"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";
import BookRide from "@/components/BookRide";
import { CreditCard, MapPin, Star, Zap, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/i18n";

const FEATURES: { icon: LucideIcon; titleKey: string; descKey: string }[] = [
  { icon: Zap, titleKey: "home.featBook", descKey: "home.featBookDesc" },
  { icon: MapPin, titleKey: "home.featTrack", descKey: "home.featTrackDesc" },
  { icon: CreditCard, titleKey: "home.featPay", descKey: "home.featPayDesc" },
];

export default function Home() {
  const { t } = useLanguage();
  const { data: session, isPending } = useSession();
  const user = session?.user as { user_type?: string } | undefined;
  const router = useRouter();
  // B2: the splash shows only on the first visit — once it has played,
  // a flag in localStorage skips it on every later load.
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem("smartride_seen_splash") === "1";
    } catch {
      seen = false;
    }
    if (seen) {
      setSplash(false);
      return;
    }
    const t = setTimeout(() => {
      setSplash(false);
      try {
        localStorage.setItem("smartride_seen_splash", "1");
      } catch {
        /* splash flag is best-effort */
      }
    }, 1500);
    return () => clearTimeout(t);
  }, []);

  // Drivers have their own home (driver dashboard) — the booking
  // screen is for passengers only.
  useEffect(() => {
    if (!isPending && user?.user_type === "driver") {
      router.replace("/driver/dashboard");
    }
  }, [isPending, user, router]);

  if (splash) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center bg-forest">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="Innovix SharedRide" className="h-20 w-20 rounded-2xl object-contain" />
        <h1 className="mt-4 text-2xl font-medium text-white">Innovix SharedRide</h1>
        <div className="mt-6 h-1 w-32 overflow-hidden rounded-full bg-white/20">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-mint" />
        </div>
      </div>
    );
  }

  // Logged-in passenger: the home IS the booking screen — map first,
  // search card on it, trip tickets below. No brochure in the way.
  if (!isPending && user && user.user_type !== "driver") {
    return <BookRide />;
  }

  if (!isPending && user?.user_type === "driver") {
    return null;
  }

  // Logged-out landing — slimmed to a hero and one feature strip. The
  // old stats band, how-it-works, pricing comparison, trusted-drivers
  // and CTA sections were brochure, not a taxi app.
  return (
    <div className="min-w-0">
      {/* Hero — dark green, two columns */}
      <section className="bg-forest">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div className="min-w-0">
            <p className="badge mb-5"><span className="inline-block h-2 w-2 animate-pulse rounded-full bg-forest" /> {t("home.badge")}</p>
            <h1 className="text-[40px] font-medium leading-[1.1] text-mint sm:text-5xl lg:text-[60px]">
              {t("home.heroTitle")}
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-white/85">
              {t("home.heroSub")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/find-ride" className="btn-mint px-7 py-3.5 text-base">{t("home.findRide")}</Link>
              <Link href="/driver/register" className="btn rounded-[12px] border border-mint/60 px-7 py-3.5 text-base text-mint hover:bg-white/10">{t("home.becomeDriver")}</Link>
            </div>
            <p className="mt-6 text-sm text-mint/80"><span className="inline-flex items-center gap-0.5 align-middle" aria-hidden>{[0, 1, 2, 3, 4].map((i) => (<Star key={i} className="h-4 w-4 fill-current" />))}</span> · {t("home.trusted")}</p>
          </div>
          <div className="relative min-w-0">
            <div className="overflow-hidden rounded-[24px]">
              <Image src="/bg2.png" alt="SharedRide car in Yangon" width={900} height={620} className="h-auto w-full object-cover" priority />
            </div>
            <div className="absolute -bottom-5 left-4 right-4 rounded-[20px] bg-white p-5 shadow-[0_8px_32px_rgba(0,0,0,0.25)] sm:left-8 sm:right-8">
              <h2 className="text-base font-medium text-forest">{t("home.cardTitle")}</h2>
              <p className="mt-1 text-sm text-forest/70">{t("home.cardSub")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="badge">{t("home.chipDoor")}</span>
                <span className="badge">{t("home.chipSave")}</span>
                <span className="badge">{t("home.chipMatch")}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features trio — white */}
      <section className="bg-white dark:bg-[#0f2416]">
        <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="section-title">{t("home.whyTitle")}</h2>
          <p className="section-sub max-w-xl">{t("home.whySub")}</p>
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.titleKey} className="card">
                  <Icon aria-hidden className="h-8 w-8 text-forest dark:text-mint" />
                  <h3 className="mt-3 text-lg font-medium text-forest dark:text-mint">{t(f.titleKey)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-forest/70 dark:text-mint/70">{t(f.descKey)}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
