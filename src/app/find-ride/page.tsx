"use client";

import AuthGuard from "@/components/AuthGuard";
import RoleGuard from "@/components/RoleGuard";
import BookRide from "@/components/BookRide";
import { useLanguage } from "@/lib/i18n";

/** Passenger-only booking screen. The screen itself lives in BookRide
    so the logged-in home (`/`) can render the same screen. */
export default function FindRidePage() {
  const { t } = useLanguage();
  return (
    <AuthGuard>
      <RoleGuard
        allow={["passenger"]}
        redirectTo="/driver/dashboard"
        message={t("role.passengerOnly")}
      >
        <BookRide />
      </RoleGuard>
    </AuthGuard>
  );
}
