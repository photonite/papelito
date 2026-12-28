const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/u;
const LTR = /\p{Script=Latin}|\p{Script=Cyrillic}|\p{Script=Greek}/u;

/** The way a text reads, by its first letter, as `dir="auto"` decides. Text with no letters takes `fallback`. */
export function textDirection(text: string, fallback: "ltr" | "rtl"): "ltr" | "rtl" {
  for (const ch of text) {
    if (RTL.test(ch)) return "rtl";
    if (LTR.test(ch)) return "ltr";
  }
  return fallback;
}

/** Right-to-left text in a right-to-left isolate, so plain text around it in the other direction cannot pull it out of order. */
export const isolate = (text: string) => (textDirection(text, "ltr") === "rtl" ? `⁧${text}⁩` : text);
