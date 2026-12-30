"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { AvatarPicker } from "@/components/account/avatar-picker";
import { useTrackedTransition } from "@/components/saving/fetch-activity";
import { Avatar } from "@/components/ui/avatar";
import { quiet } from "@/components/ui/buttons";
import { boxField } from "@/components/ui/form-field-styles";
import { choiceValue, currentChoice, type Choice, type Origami } from "@/lib/avatars";
import { NAME_MAX } from "@/lib/user-name";
import { saveName } from "./actions";

type Props = { next?: string; initial: string; url: string | null; photo: string | null; start: Origami };

/** The name to keep (Google's filled in) and the current avatar, which is saved only if the person changes it. */
export function NameForm({ next, initial, url, photo, start }: Props) {
  const t = useTranslations("welcome");
  const ta = useTranslations("avatar");
  const [name, setName] = useState(initial);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startSave] = useTrackedTransition();
  const shown = chosen === null ? url : chosen === "photo" ? photo : `origami:${chosen.animal}:${chosen.color}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startSave(async () => {
      // On success the action redirects, so a result means it failed.
      const result = await saveName(name, next, chosen === null ? undefined : choiceValue(chosen));
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-3">
      <div className="flex flex-col items-center gap-1">
        <Avatar name={name} url={shown} size={72} />
        <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)} className={quiet} data-testid="welcome-change-avatar">
          {picking ? ta("done") : ta("change")}
        </button>
      </div>
      {picking && <AvatarPicker value={chosen ?? currentChoice(url, !!photo)} start={start} photo={photo} onChange={setChosen} />}
      <label className="flex flex-col gap-1 text-start text-sm">
        {t("label")}
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_MAX} autoComplete="name" required autoFocus className={boxField} />
      </label>
      <p className="text-xs opacity-70">{t("hint")}</p>
      {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-lg bg-foreground px-4 py-2.5 font-medium text-background hover:opacity-90 disabled:opacity-60">
        {t("submit")}
      </button>
    </form>
  );
}
