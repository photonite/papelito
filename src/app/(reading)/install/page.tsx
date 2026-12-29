import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Reading } from "../reading";
import { InstallButton } from "./install-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("install");
  return { title: t("metaTitle"), description: t("metaDescription") };
}

/** Each device and how many steps it has. */
const DEVICES = [["android", 3], ["ios", 3], ["desktop", 3]] as const;
type Device = (typeof DEVICES)[number][0];

/** The visitor's own kind of device, from the browser it says it is. An iPad that reports itself as a Mac counts as a computer: its steps are still under Other devices. */
function deviceOf(agent: string): Device {
  if (/iPhone|iPad|iPod/.test(agent)) return "ios";
  if (/Android/.test(agent)) return "android";
  return "desktop";
}

export default async function InstallPage() {
  const t = await getTranslations("install");
  const mine = deviceOf((await headers()).get("user-agent") ?? "");
  const steps = ([device, count]: (typeof DEVICES)[number]) => (
    <section key={device} data-testid={`install-${device}`}>
      <h2 className="mb-2 text-base font-semibold">{t(device)}</h2>
      <ol className="flex list-decimal flex-col gap-1.5 ps-5">
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>{t(`${device}${i + 1}`)}</li>
        ))}
      </ol>
    </section>
  );
  return (
    <Reading title={t("title")}>
      <p>{t("intro")}</p>
      <InstallButton />
      {/* Only the visitor's own device is open; the others are a tap away. */}
      {steps(DEVICES.find(([device]) => device === mine)!)}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline">{t("otherDevices")}</summary>
        <div className="flex flex-col gap-5 pt-2">{DEVICES.filter(([device]) => device !== mine).map(steps)}</div>
      </details>
    </Reading>
  );
}
