import { renderLayout } from "./layout";
import { translatorFor } from "@/i18n/translate";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";

/** The email with a sign-in link and its 6-digit code, in the language the visitor was using. */
export function renderSignInEmail(code: string, url: string, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale, "email");
  return {
    subject: t("signInSubject", { code }),
    ...renderLayout({
      headline: t("signInHeading"),
      code,
      body: [t("signInBody")],
      main: { label: t("signInButton"), url },
      footer: t("signInIgnore"),
      locale,
    }),
  };
}

/** Sent to someone already signed in, to prove it is them. No link: it would open the browser, whose sign-in the installed app cannot see. */
export function renderConfirmEmail(code: string, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale, "email");
  return {
    subject: t("confirmCodeSubject", { code }),
    ...renderLayout({ headline: t("confirmCodeHeading"), code, body: [t("confirmCodeBody")], footer: t("confirmCodeIgnore"), locale }),
  };
}
