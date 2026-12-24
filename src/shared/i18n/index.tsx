"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { en } from "./en";
import { my } from "./my";

export type Lang = "en" | "my";

const STORAGE_KEY = "smartride_lang";

/**
 * App language. English is the default ("English first"); the header
 * toggle switches to Myanmar. The choice is stored in localStorage so
 * it survives reloads. Server-rendered content (notifications, emails)
 * is not covered — those are produced server-side without the
 * client-side preference.
 *
 * Dictionaries are flat key -> string maps. `t` falls back to English,
 * then to the key itself, so a missing Myanmar string never breaks a
 * render. Add new keys in both `en` and `my` when you add UI text.
 */
const dicts: Record<Lang, Record<string, string>> = { en, my };

interface LanguageValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Translate a key, interpolating {vars}. Falls back to English, then the key. */
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageValue>({
  lang: "en",
  setLang: () => {},
  t: (key) => dicts.en[key] ?? key,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "my") setLangState(saved);
    } catch {
      /* storage unavailable — stay on English */
    }
  }, []);

  useEffect(() => {
    try {
      document.documentElement.lang = lang === "my" ? "my" : "en";
    } catch {
      /* noop */
    }
  }, [lang]);

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable — choice lasts for this session only */
    }
  };

  const t = useCallback((key: string, vars?: Record<string, string | number>) => {
    let out = dicts[lang][key] ?? dicts.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        out = out.replaceAll(`{${k}}`, String(v));
      }
    }
    return out;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

/** Compact EN / မြန်မာ segmented toggle for the header. */
export function LanguageToggle() {
  const { lang, setLang, t } = useLanguage();
  return (
    <div
      className="flex items-center rounded-full bg-forest/5 p-0.5"
      role="group"
      aria-label={t("nav.language")}
    >
      {(["en", "my"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
            lang === l ? "bg-mint text-forest" : "hover:text-forest dark:hover:text-mint"
          }`}
        >
          {l === "en" ? "EN" : "မြန်မာ"}
        </button>
      ))}
    </div>
  );
}
