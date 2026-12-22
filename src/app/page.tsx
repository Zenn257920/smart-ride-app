"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/features/auth/auth-client";
import BookRide from "@/features/rides/BookRide";

export default function Home() {
  const { data: session, isPending } = useSession();
  const router = useRouter();
  const driver = (session?.user as { user_type?: string } | undefined)?.user_type === "driver";
  useEffect(() => {
    if (driver) router.replace("/driver/dashboard");
  }, [driver, router]);

  if (driver) return null;
  return <BookRide guest={!session} pending={isPending} />;
}
