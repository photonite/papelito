import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { FetchActivityProvider } from "@/components/saving/fetch-activity";
import { RefreshRunner } from "@/components/saving/live-refresh";
import { Kalam, Lemonada } from "next/font/google";
import { IntlProvider } from "@/components/account/intl-provider";
import { OperationProvider } from "@/components/saving/operation-provider";
import { OperationStatus } from "@/components/saving/operation-status";
import { PendingNotesProvider } from "@/components/card/pending-notes";
import { Tooltips } from "@/components/ui/tooltips";
import "./globals.css";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { installScript } from "@/lib/install-script";

const kalam = Kalam({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-kalam" });
// Kalam has no Arabic letters. This one is played with for the same handwritten feel, loaded only when a page uses Arabic.
const arabicHand = Lemonada({ subsets: ["arabic"], variable: "--font-arabic-hand" });

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_DESCRIPTION,
};

// The browser bar and installed app's title bar follow the device's scheme, not the in-app color mode.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ece6d8" }, // light --page in styles/theme.css
    { media: "(prefers-color-scheme: dark)", color: "#1c1b19" }, // dark --page in styles/theme.css
  ],
};

// Runs before first paint, so a chosen color mode never flashes.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
// The page is written before the language is known, so this sets its language before first paint, from the cookie that remembers the choice.
const languageScript = `try{var m=document.cookie.match(/(?:^|; )locale=(en|es|ar)/);var l=m?m[1]:(navigator.language||"en").slice(0,2);if(l!=="es"&&l!=="ar")l="en";var h=document.documentElement;h.lang=l}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${kalam.variable} ${arabicHand.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: languageScript }} />
        <script dangerouslySetInnerHTML={{ __html: installScript }} />
      </head>
      <body className="antialiased">
        <Suspense>
          <IntlProvider>
            <OperationProvider>
              <FetchActivityProvider>
                <PendingNotesProvider>
                  {children}
                  <OperationStatus />
                </PendingNotesProvider>
                <Tooltips />
                <RefreshRunner />
              </FetchActivityProvider>
            </OperationProvider>
          </IntlProvider>
        </Suspense>
      </body>
    </html>
  );
}
