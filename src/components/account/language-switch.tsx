"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { applyLocale, LOCALES, LOCALE_NAMES, type Locale } from "@/i18n/locales";
import { postTrackedSave } from "@/lib/form-operations/client-request";
import { useTrackedRouter } from "@/components/saving/fetch-activity";
import { useBackgroundSave } from "@/components/saving/use-background-save";
import { boxField, fieldError } from "@/components/ui/form-field-styles";

/** The language choice, a list so more languages fit. Each language is written in itself, so it can be found whatever the page is in. */
export function LanguageSwitch() {
  const t = useTranslations("language");
  const operationsText = useTranslations("formOperations");
  const current = useLocale() as Locale;
  const router = useTrackedRouter();
  const save = useBackgroundSave();
  const [chosen, setChosen] = useState<Locale>(current);
  const [seen, setSeen] = useState<Locale>(current);
  const [error, setError] = useState<string>();
  if (seen !== current) {
    setSeen(current);
    setChosen(current);
  }
  const choose = (next: Locale) => {
    if (next === chosen) return;
    setError(undefined);
    setChosen(next);
    // Apply the cookie immediately so the refreshed page renders the new language at once while user_settings saves in the background.
    applyLocale(next);
    router.refresh();
    const authErr = operationsText("authenticationError");
    save({
      scope: "account:locale",
      label: t("label"),
      order: "account:locale",
      snapshot: { kind: "account-locale", locale: next },
      repeatable: true,
      authenticationError: authErr,
      send: async (token) => {
        const body = new FormData();
        body.set("locale", next);
        const response = await postTrackedSave("/api/form-saves/account/locale", token, next, body);
        if (response.status === 401) return { status: "failed", error: authErr };
        if (response.status >= 400 && response.status < 500) return { status: "failed", error: t("label") };
        if (!response.ok) return { status: "unknown" };
        return { status: "succeeded", value: undefined };
      },
      after: (outcome) => {
        if (outcome.status === "failed") setError(outcome.error);
        else if (outcome.status === "unknown") setError(operationsText("unknown"));
      },
    });
  };
  return (
    <div>
      <select aria-label={t("label")} value={chosen} onChange={(e) => choose(e.target.value as Locale)} className={`${boxField} w-full min-h-11`}>
        {LOCALES.map((l) => <option key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</option>)}
      </select>
      {error && <p role="alert" className={fieldError}>{error}</p>}
    </div>
  );
}
