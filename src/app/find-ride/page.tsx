"use client";

import AuthGuard from "@/features/auth/AuthGuard";
import RoleGuard from "@/features/auth/RoleGuard";
import BookRide from "@/features/rides/BookRide";
import { useLanguage } from "@/shared/i18n/i18n";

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
