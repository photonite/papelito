import { renderLayout, userText } from "./layout";
import { translatorFor } from "@/i18n/translate";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { CONTACT_EMAIL } from "@/lib/brand";

/** `alice@new.test` as `a***@new.test`: enough for the owner to recognize, not enough to hand out. */
export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  return `${[...(local ?? "")][0] ?? ""}***@${domain ?? ""}`;
}

// shortcut: times are shown in UTC, as the notice is sent without the person's time zone; use theirs if one is ever stored.
const when = (at: Date, locale: Locale) =>
  `${new Intl.DateTimeFormat(locale, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(at)} UTC`;

/** Sent to the new address: its code and button finish the change. */
export function renderEmailChangeEmail(code: string, url: string, current: string, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale, "email");
  return {
    subject: t("emailChangeSubject", { code }),
    ...renderLayout({
      headline: t("emailChangeHeading"),
      code,
      body: [t("emailChangeBody", { current: userText(current, 254) })],
      main: { label: t("emailChangeButton"), url },
      footer: t("emailChangeIgnore"),
      locale,
    }),
  };
}

/** The security notices carry a link to the Account page, which needs signing in, and no way to sign in. */
function notice(locale: Locale, subject: string, heading: string, body: string[], accountUrl: string) {
  const t = translatorFor(locale, "email");
  return {
    subject,
    ...renderLayout({ headline: heading, body, main: { label: t("openAccount"), url: accountUrl }, footer: t("securityFooter"), locale }),
  };
}

/** Sent to the old address once a change took effect. */
export function renderEmailChangedNotice(newEmail: string, at: Date, accountUrl: string, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale, "email");
  return notice(locale, t("emailChangedSubject"), t("emailChangedHeading"),
    [t("emailChangedBody", { when: when(at, locale), masked: userText(maskEmail(newEmail), 254) }), t("notYou", { contact: CONTACT_EMAIL })], accountUrl);
}

export function renderPasskeyAddedNotice(name: string, at: Date, accountUrl: string, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale, "email");
  return notice(locale, t("passkeyAddedSubject"), t("passkeyAddedHeading"),
    [t("passkeyAddedBody", { when: when(at, locale), name: userText(name, 60) }), t("removeIfNotYou", { contact: CONTACT_EMAIL })], accountUrl);
}

export function renderGoogleConnectedNotice(google: string, at: Date, accountUrl: string, locale: Locale = DEFAULT_LOCALE) {
  const t = translatorFor(locale, "email");
  return notice(locale, t("googleConnectedSubject"), t("googleConnectedHeading"),
    [t("googleConnectedBody", { when: when(at, locale), google: userText(google, 254) }), t("removeIfNotYou", { contact: CONTACT_EMAIL })], accountUrl);
}
