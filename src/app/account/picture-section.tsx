"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Avatar } from "@/components/ui/avatar";
import { AvatarPicker } from "@/components/account/avatar-picker";
import { SyncGlitter } from "@/components/card/pending-notes";
import { useTrackedRouter, useTrackedTransition } from "@/components/saving/fetch-activity";
import { choiceValue, currentChoice, type Choice, type Origami } from "@/lib/avatars";
import { saveAvatar } from "./actions";
import { Part } from "./part";

const urlOf = (choice: Choice, photo: string | null) => (choice === "photo" ? photo : `origami:${choice.animal}:${choice.color}`);

/**
 * The person's avatar at the top of the page (beside `children`), then `after`, then the Picture part that changes it. A choice shows at once in both,
 * glittering while it saves, and the previous one comes back if the save fails.
 */
export function PictureSection({ name, url, photo, start, children, after }: { name: string; url: string | null; photo: string | null; start: Origami; children: React.ReactNode; after: React.ReactNode }) {
  const t = useTranslations("avatar");
  const router = useTrackedRouter();
  const [pending, run] = useTrackedTransition();
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [error, setError] = useState(false);
  const value = chosen ?? currentChoice(url, !!photo);
  const shown = chosen ? urlOf(chosen, photo) : url;

  function choose(choice: Choice) {
    const before = chosen;
    setChosen(choice);
    setError(false);
    run(async () => {
      // A save that can't reach the server throws; it fails the same way.
      if ((await saveAvatar(choiceValue(choice)).catch(() => ({ error: true }))).error) {
        setChosen(before);
        setError(true);
      } else router.refresh();
    });
  }

  return (
    <>
      <div className="flex items-center gap-4 px-1">
        <span aria-busy={pending} data-testid="account-avatar" className="relative shrink-0 overflow-hidden rounded-full">
          <Avatar name={name} url={shown} size={64} />
          {pending && <SyncGlitter />}
        </span>
        {children}
      </div>
      {after}
      <Part id="account-picture" icon="🎨" title={t("heading")}>
        <p className="note-muted">{t("intro")}</p>
        <AvatarPicker value={value} start={start} photo={photo} onChange={choose} />
        {error && <p role="alert" className="text-danger">{t("saveFailed")}</p>}
      </Part>
    </>
  );
}
