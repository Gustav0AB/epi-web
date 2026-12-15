import { UiProvider } from "@epi/ui";
import { createContext, useContext, useState } from "react";
import { errorMessage, setErrorLanguage } from "./error-messages";
import es from "./locales/es.json";
import en from "./locales/en.json";

// ponytail: i18n casero (contexto + diccionario plano, editable en
// lib/locales/*.json sin tocar código). Migrar a react-i18next solo si se
// necesitan plurales/interpolación compleja.

export type Lang = "es" | "en";

const DICT = { es, en } as const;

export type I18nKey = keyof (typeof DICT)["es"];

type I18nValue = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: I18nKey) => string;
  errorMessage: (code: string, fallback?: string) => string;
};

const I18nContext = createContext<I18nValue>({
  lang: "es",
  errorMessage,
  setLang: () => {},
  t: (k) => DICT.es[k],
});

export function resolveInitialLanguage(saved: string | null, languages: readonly string[]): Lang {
  if (saved === "es" || saved === "en") return saved;
  for (const language of languages) {
    const base = language.toLowerCase().split(/[-_]/)[0];
    if (base === "es" || base === "en") return base;
  }
  return "es";
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(
    () => {
      let saved: string | null = null;
      try { saved = localStorage.getItem("lang"); } catch { /* Browser storage may be unavailable. */ }
      const languages = typeof navigator === "undefined" ? [] : [...(navigator.languages ?? []), navigator.language];
      const initial = resolveInitialLanguage(saved, languages.filter((language): language is string => Boolean(language)));
      setErrorLanguage(initial);
      return initial;
    }
  );
  const setLang = (l: Lang) => {
    if (l !== "es" && l !== "en") return;
    setErrorLanguage(l);
    try { localStorage.setItem("lang", l); } catch { /* Keep the current session usable. */ }
    setLangState(l);
  };
  const t = (key: I18nKey) => DICT[lang][key] ?? DICT.es[key];
  return (
    <I18nContext.Provider value={{ lang, setLang, t, errorMessage: (code, fallback) => errorMessage(code, fallback, lang) }}>
      <UiProvider lang={lang} t={t}>{children}</UiProvider>
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
