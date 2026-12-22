"use client";

import { useEffect, useState } from "react";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { geocode, type GeocodeHit } from "./directions";
import { YANGON_PLACES } from "./yangon-places";
import { useLanguage } from "@/shared/i18n/i18n";
import { Sheet } from "@/shared/layout/TripLayout";

export function placeNamed(name: string, lang: "my" | "en" = "en"): GeocodeHit {
  const p = YANGON_PLACES.find((p) => p.en === name)!;
  return { label: p[lang], lat: p.lat, lng: p.lng };
}

interface PlacePickerProps {
  guest: boolean;
  pickup: boolean;
  close: () => void;
  onSelect: (place: GeocodeHit) => void;
  onMap: () => void;
  locate: () => void;
}

export default function PlacePicker({ guest, pickup, close, onSelect, onMap, locate }: PlacePickerProps) {
  const { lang, t } = useLanguage();
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<GeocodeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const q = query.trim().toLowerCase();
  const local = YANGON_PLACES.filter((p) => p.en.toLowerCase().includes(q) || p.my.includes(q)).map((p) => ({
    label: p[lang],
    lat: p.lat,
    lng: p.lng,
  }));
  const hits = [...local, ...matches.filter((p) => !local.some((x) => x.lat === p.lat && x.lng === p.lng))];

  useEffect(() => {
    setMatches([]);
    if (guest || q.length < 3) {
      setSearching(false);
      return;
    }
    let current = true;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const result = await geocode(q);
        if (current) setMatches(result);
      } catch {
        // Keep the built-in Yangon gazetteer available when geocoding is offline.
      } finally {
        if (current) setSearching(false);
      }
    }, 400);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, guest]);

  return (
    <Sheet title={t(pickup ? "find.from" : "find.to")} close={close}>
      <form
        className="sr-place-input"
        onSubmit={(e) => {
          e.preventDefault();
          if (hits[0] && q) onSelect(hits[0]);
        }}
      >
        <Search size={18} aria-hidden />
        <input
          autoFocus
          autoComplete="off"
          aria-label={t("loc.searchPlaceholder")}
          placeholder={t("loc.searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </form>
      <div className="sr-place-actions">
        {pickup && (
          <button type="button" onClick={locate}>
            <LocateFixed size={18} />
            {t("loc.useMyLocation")}
          </button>
        )}
        <button type="button" onClick={onMap}>
          <MapPin size={18} />
          {t("find.pickOnMap")}
        </button>
      </div>
      <div className="sr-place-results">
        {hits.map((hit) => (
          <button key={hit.lat + "," + hit.lng + hit.label} type="button" onClick={() => onSelect(hit)}>
            <MapPin size={17} aria-hidden />
            {hit.label}
          </button>
        ))}
        {searching ? <p>{t("loc.searching")}</p> : !hits.length && <p>{t("plan.empty")}</p>}
      </div>
    </Sheet>
  );
}
