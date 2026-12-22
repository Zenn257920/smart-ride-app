"use client";

import { useEffect, useState } from "react";
import { BellPlus } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";
import {
  ensurePushToken,
  isPushSupported,
  requestPushPermission,
  type PushStatus,
} from "./push-client";

/**
 * "Enable push notifications" affordance, shown in the notifications
 * bell dropdown footer. States:
 * - unsupported (no service worker / Notification / PushManager):
 *   hidden entirely — nothing the user can do.
 * - denied (browser permission blocked): a muted note pointing at
 *   browser settings; the button can't help until it's unblocked.
 * - default: the enable button. Tapping asks the browser for
 *   permission, then registers this browser's FCM token.
 * - enabled: confirmation text. A granted permission re-registers
 *   the token silently on mount, so the token stays fresh.
 * - error: the button again, with a retry hint underneath.
 */
export default function PushEnableButton() {
  const { t } = useLanguage();
  const [status, setStatus] = useState<PushStatus>("default");

  useEffect(() => {
    if (!isPushSupported()) {
      setStatus("unsupported");
      return;
    }
    if (Notification.permission === "denied") {
      setStatus("denied");
      return;
    }
    if (Notification.permission === "granted") {
      ensurePushToken().then((ok) => setStatus(ok ? "enabled" : "error"));
      return;
    }
    setStatus("default");
  }, []);

  if (status === "unsupported") return null;

  if (status === "denied") {
    return (
      <p className="text-center text-xs text-forest/60 dark:text-mint/60">
        {t("push.denied")}
      </p>
    );
  }

  if (status === "enabled") {
    return (
      <p className="text-center text-xs font-medium text-forest dark:text-mint">
        {t("push.enabled")}
      </p>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled={status === "enabling"}
        onClick={async () => {
          setStatus("enabling");
          setStatus(await requestPushPermission());
        }}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-forest px-4 py-2.5 text-sm font-medium text-white hover:bg-forest/90 disabled:opacity-60 dark:bg-mint dark:text-forest dark:hover:bg-mint/90"
      >
        <BellPlus aria-hidden className="h-4 w-4" />
        {status === "enabling" ? t("push.enabling") : t("push.enable")}
      </button>
      {status === "error" ? (
        <p className="mt-2 text-center text-xs text-forest/60 dark:text-mint/60">
          {t("push.error")}
        </p>
      ) : null}
    </div>
  );
}
