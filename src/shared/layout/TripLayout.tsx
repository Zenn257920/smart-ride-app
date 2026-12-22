"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CarFront, Map, MapPin, X } from "lucide-react";
import { useLanguage } from "@/shared/i18n/i18n";

export function TripBanner({ title }: { title: string }) {
  const { t } = useLanguage();
  return (
    <div className="sr-banner">
      <h1>{title}</h1>
      <span>
        <MapPin size={16} aria-hidden />
        {t("plan.city")}
      </span>
    </div>
  );
}

// The welcome artwork is separate from Leaflet. It never supplies coordinates
// for a booking or positions for a live driver.
export function YangonCover({ onExplore }: { onExplore?: () => void }) {
  const { t, lang } = useLanguage();
  return (
    <div className="sr-cover">
      <div className="sr-art">
        <div className="sr-city" />
        {onExplore && (
          <>
            <svg className="sr-cover-line" viewBox="0 0 920 810" aria-hidden>
              <path
                id="welcome-path"
                d="M275 161L334 256 341 265 357 272 399 290 412 296 416 305 426 357 409 397 425 477 455 538 574 521 624 515 645 650"
              />
              <use href="#welcome-path" />
            </svg>
            <div className="sr-origin">
              <i className="sr-start" />
              <strong>{lang === "my" ? "လှည်းတန်း" : "Hledan"}</strong>
            </div>
            <div className="sr-arrival">
              <i className="sr-end" />
              <strong>{lang === "my" ? "ဆူးလေဘုရား" : "Sule Pagoda"}</strong>
            </div>
            <span className="sr-time">
              <CarFront size={17} aria-hidden />
              {t("plan.sample")}
            </span>
          </>
        )}
      </div>
      {onExplore && (
        <button type="button" className="sr-explore" onClick={onExplore}>
          <Map size={18} />
          {t("plan.map")}
        </button>
      )}
    </div>
  );
}

export function Sheet({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { t } = useLanguage();
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      className="sr-sheet"
      ref={dialog}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="sr-between mb-4">
          <h2>{title}</h2>
          <button type="button" onClick={close} aria-label={t("common.close")}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
