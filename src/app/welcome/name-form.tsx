"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { boxField } from "@/components/ui/form-field-styles";
import { NAME_MAX } from "@/lib/user-name";
import { saveName } from "./actions";

/** Asks for a name, then goes on to `next`. On the Account page it starts from the current name. */
export function NameForm({ next, initial = "" }: { next?: string; initial?: string }) {
  const t = useTranslations("welcome");
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      // On success the action redirects, so a result means it failed.
      const result = await saveName(name, next);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-xs flex-col gap-3">
      <label className="flex flex-col gap-1 text-start text-sm">
        {t("label")}
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_MAX} autoComplete="name" required autoFocus={!initial} className={boxField} />
      </label>
      <p className="text-xs opacity-70">{t("hint")}</p>
      {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90 disabled:opacity-60">
        {t(initial ? "save" : "submit")}
      </button>
    </form>
  );
}
