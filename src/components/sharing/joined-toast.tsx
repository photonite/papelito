"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Toast } from "@/components/ui/toast";

const PARAM = "joined";

/** After someone joins a board they land on it with ?joined=1: say so once, and take the mark off the address. */
export function JoinedToast() {
  const t = useTranslations("boardInvite");
  const router = useRouter();
  const pathname = usePathname();
  const [shown, setShown] = useState(false);
  // Strict mode runs the effect twice; the second pass must still know the mark was there.
  const joined = useRef(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has(PARAM)) {
      joined.current = true;
      url.searchParams.delete(PARAM);
      router.replace(url.pathname + url.search + url.hash, { scroll: false });
    }
    if (!joined.current) return;
    const show = setTimeout(() => setShown(true), 0);
    return () => clearTimeout(show);
  }, [router, pathname]);

  const confetti = ["#f7d15c", "#f08aa8", "#7fb5e6", "#7cc48f", "#f4a259", "#b79ae6"];
  return (
    <Toast
      message={shown || null}
      icon="🎉"
      testid="joined-toast"
      wrap
      className="joined-toast inset-x-3 bottom-6 z-50 mx-auto w-fit max-w-md"
      onClose={() => setShown(false)}
      extra={(
        <span aria-hidden className="joined-confetti">
          {confetti.map((color, i) => <i key={color} style={{ "--c": color, "--i": i } as React.CSSProperties} />)}
        </span>
      )}
    >
      <span className="flex flex-col">
        <strong className="font-hand text-xl leading-6">{t("joinedTitle")}</strong>
        <span>{t("joined")}</span>
      </span>
    </Toast>
  );
}
