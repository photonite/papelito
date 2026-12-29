import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Reading } from "../reading";
import { CONTACT_EMAIL as CONTACT } from "@/lib/brand";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("privacy");
  return { title: t("metaTitle") };
}

const SECTIONS = [6, 9, 3, 5, 2, 3];

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  return (
    <Reading title={t("title")}>
      {SECTIONS.map((count, i) => (
        <section key={i}>
          <h2 className="mb-2 text-base font-semibold">{t(`s${i + 1}`)}</h2>
          <ul className="flex list-disc flex-col gap-1.5 ps-5">
            {Array.from({ length: count }, (_, j) => (
              <li key={j}>{t(`s${i + 1}i${j + 1}`)}</li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <h2 className="mb-2 text-base font-semibold">{t("contactTitle")}</h2>
        <p>{t("contact", { email: CONTACT })}</p>
      </section>
    </Reading>
  );
}
