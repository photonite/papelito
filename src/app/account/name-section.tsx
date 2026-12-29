"use client";

import { useState, type FormEvent } from "react";
import { useTrackedTransition } from "@/components/saving/fetch-activity";
import { useTranslations } from "next-intl";
import { primary } from "@/components/ui/buttons";
import { boxField } from "@/components/ui/form-field-styles";
import { NAME_MAX } from "@/lib/user-name";
import { saveName } from "@/app/welcome/actions";

export function NameSection({ initial }: { initial: string }) {
  const t = useTranslations("accountPage");
  const w = useTranslations("welcome");
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTrackedTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      // On success the action reloads this page with the new name.
      const result = await saveName(name, "/account");
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <p className="note-muted">{t("nameIntro")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{w("label")}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="name" required className={`${boxField} w-full`} />
        </label>
        <button type="submit" disabled={pending || name.trim() === initial.trim()} className={primary}>{t("save")}</button>
      </div>
      {error && <p role="alert" className="text-danger">{w(error)}</p>}
    </form>
  );
}
