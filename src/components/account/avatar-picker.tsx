"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ANIMALS, COLORS, origamiPath, type Choice, type Origami } from "@/lib/avatars";

const choiceButton = "grid place-items-center rounded-full p-0.5 aria-pressed:ring-2 aria-pressed:ring-current motion-safe:transition-transform hover:scale-110";

/**
 * Pick an avatar: the Google photo (only when there is one), a color, then an animal drawn in that color. `start` is
 * the animal shown while the photo is chosen.
 */
export function AvatarPicker({ value, start, photo, onChange }: { value: Choice; start: Origami; photo: string | null; onChange: (choice: Choice) => void }) {
  const t = useTranslations("avatar");
  const names = useTranslations("animals");
  const [shown, setShown] = useState<Origami>(value === "photo" ? start : value);
  const current = value === "photo" ? shown : value;
  const choose = (origami: Origami) => {
    setShown(origami);
    onChange(origami);
  };

  return (
    <div className="flex flex-col gap-3" data-testid="avatar-picker">
      {photo && (
        <button type="button" aria-pressed={value === "photo"} onClick={() => onChange("photo")} className="flex items-center gap-2 self-start rounded-full p-0.5 pe-3 aria-pressed:ring-2 aria-pressed:ring-current">
          {/* eslint-disable-next-line @next/next/no-img-element -- the person's own Google photo */}
          <img src={photo} alt="" referrerPolicy="no-referrer" className="size-10 rounded-full object-cover" />
          {t("photo")}
        </button>
      )}
      <fieldset>
        <legend className="mb-1 note-muted">{t("colorsLabel")}</legend>
        <div className="flex flex-wrap gap-1 max-sm:gap-0">
          {COLORS.map((color) => (
            <button key={color} type="button" aria-label={t(`colors.${color}`)} data-tooltip={t(`colors.${color}`)} aria-pressed={value !== "photo" && color === current.color} onClick={() => choose({ ...current, color })} className={choiceButton}>
              {/* eslint-disable-next-line @next/next/no-img-element -- an animal drawn at build time */}
              <img src={origamiPath({ ...current, color })} alt="" className="size-9 rounded-full max-sm:size-7" />
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1 note-muted">{t("animalsLabel")}</legend>
        <div className="grid max-h-72 grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-1 overflow-y-auto p-1">
          {ANIMALS.map((animal) => (
            <button key={animal} type="button" aria-label={names(animal)} data-tooltip={names(animal)} aria-pressed={value !== "photo" && animal === current.animal} onClick={() => choose({ ...current, animal })} className={choiceButton}>
              {/* eslint-disable-next-line @next/next/no-img-element -- an animal drawn at build time */}
              <img src={origamiPath({ animal, color: current.color })} alt="" loading="lazy" className="size-11 rounded-full" />
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
