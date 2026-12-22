"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/shared/layout/TripLayout";
import { useLanguage } from "@/shared/i18n/i18n";
import { localInputValue } from "@/shared/format";

interface OptionProps<T> {
  value: T;
  onChange: (value: T) => void;
  close: () => void;
}

export function DepartureSheet({ value, onChange, close }: OptionProps<string>) {
  const { t } = useLanguage();
  const [schedule, setSchedule] = useState(() => value || localInputValue(new Date(Date.now() + 3_600_000)));

  return (
    <Sheet title={t("find.departure")} close={close}>
      <button
        className="sr-choice"
        onClick={() => {
          onChange("");
          close();
        }}
      >
        {t("plan.now")}
        {!value && <Check size={18} />}
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onChange(schedule);
          close();
        }}
      >
        <label className="label mt-4" htmlFor="departureTime">
          {t("plan.at")}
        </label>
        <input
          className="input"
          id="departureTime"
          type="datetime-local"
          required
          min={localInputValue()}
          value={schedule}
          onChange={(e) => setSchedule(e.target.value)}
        />
        <button className="btn-primary mt-4 w-full">{t("common.save")}</button>
      </form>
    </Sheet>
  );
}

export function SeatsSheet({ value, onChange, close }: OptionProps<number>) {
  const { t } = useLanguage();
  return (
    <Sheet title={t("book.seats")} close={close}>
      {[1, 2, 3, 4].map((n) => (
        <button
          key={n}
          className="sr-choice"
          onClick={() => {
            onChange(n);
            close();
          }}
        >
          {t(n === 1 ? "plan.seat" : "plan.seats", { n })}
          {n === value && <Check size={18} />}
        </button>
      ))}
    </Sheet>
  );
}

export function MaxFareSheet({ value, onChange, close }: OptionProps<string>) {
  const { t } = useLanguage();
  return (
    <Sheet title={t("plan.max")} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onChange(String(new FormData(e.currentTarget).get("fare") || ""));
          close();
        }}
      >
        <label className="label" htmlFor="maxPrice">
          {t("find.maxPrice")}
        </label>
        <input name="fare" id="maxPrice" className="input" type="number" min={0} defaultValue={value} />
        <button className="btn-primary mt-4 w-full">{t("common.save")}</button>
      </form>
    </Sheet>
  );
}
