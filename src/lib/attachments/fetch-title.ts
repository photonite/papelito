import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIPv4, isIPv6 } from "node:net";
import { Readable } from "node:stream";
import zlib from "node:zlib";

const MAX_TITLE_LENGTH = 200;
const DEFAULT_TIMEOUT_MS = 4_000;
const DEFAULT_MAX_BYTES = 1024 * 1024;
const POST_HEAD_BODY_BUDGET = 64 * 1024;
const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_ICON_TIMEOUT_MS = 2_000;
const DEFAULT_ICON_MAX_BYTES = 32 * 1024;
const DEFAULT_ICON_MAX_REDIRECTS = 3;
const MAX_ICON_CANDIDATES = 3;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type SafeIconMime = "image/png" | "image/x-icon" | "image/webp" | "image/gif" | "image/jpeg";

export type ResolvedAddress = { address: string; family: 4 | 6 };
export type LookupFn = (hostname: string) => Promise<ResolvedAddress[]>;

export type HttpResponseLike = {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  body: AsyncIterable<Buffer | Uint8Array>;
  abort: () => void;
};

export type RequestFn = (args: {
  url: URL;
  resolved: ResolvedAddress;
  timeoutMs: number;
  signal: AbortSignal;
  accept?: string;
}) => Promise<HttpResponseLike>;

export type TitleFetchResult =
  | { status: "ok"; title: string; icon?: string }
  | { status: "empty"; icon?: string }
  | { status: "permanent" }
  | { status: "retryable" };

function isPublicIpv4Parts(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a >= 224) return false;
  return true;
}

function parseIpv6Groups(raw: string): number[] | null {
  const withoutBrackets = raw.startsWith("[") && raw.endsWith("]") ? raw.slice(1, -1) : raw;
  const address = withoutBrackets.split("%")[0].toLowerCase();
  if (!isIPv6(address)) return null;

  let normalized = address;
  const lastColon = normalized.lastIndexOf(":");
  if (lastColon !== -1 && normalized.slice(lastColon + 1).includes(".")) {
    const v4 = normalized.slice(lastColon + 1);
    if (!isIPv4(v4)) return null;
    const [a, b, c, d] = v4.split(".").map(Number);
    const hi = ((a << 8) | b).toString(16);
    const lo = ((c << 8) | d).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - (left.length + right.length);
  if (halves.length === 1 && missing !== 0) return null;
  if (halves.length === 2 && missing < 1) return null;

  const parts = halves.length === 2 ? [...left, ...Array<string>(missing).fill("0"), ...right] : left;
  if (parts.length !== 8) return null;
  const groups = parts.map((part) => Number.parseInt(part, 16));
  if (groups.some((n) => Number.isNaN(n) || n < 0 || n > 0xffff)) return null;
  return groups;
}

/** Returns true only for publicly routable IPv4 or IPv6 addresses. */
export function isPublicIp(raw: string): boolean {
  const cleaned = raw.trim().replace(/^\[|\]$/g, "").split("%")[0];
  if (isIPv4(cleaned)) {
    const [a, b, c, d] = cleaned.split(".").map(Number);
    return isPublicIpv4Parts(a, b, c, d);
  }
  const g = parseIpv6Groups(cleaned);
  if (!g) return false;

  const embeddedIpv4 = (hi: number, lo: number) =>
    isPublicIpv4Parts((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff);

  // Unspecified (::) and loopback (::1)
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    if (g[6] === 0 && (g[7] === 0 || g[7] === 1)) return false;
    return embeddedIpv4(g[6], g[7]);
  }
  // IPv4-mapped (::ffff:0:0/96)
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    return embeddedIpv4(g[6], g[7]);
  }
  // NAT64 well-known prefix (64:ff9b::/96)
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return embeddedIpv4(g[6], g[7]);
  }
  // 6to4 (2002::/16) embeds an IPv4 address in g[1..2]
  if (g[0] === 0x2002) {
    return embeddedIpv4(g[1], g[2]);
  }
  // Unique local (fc00::/7), link-local (fe80::/10), deprecated site-local (fec0::/10), multicast (ff00::/8)
  if ((g[0] & 0xfe00) === 0xfc00) return false;
  if ((g[0] & 0xffc0) === 0xfe80) return false;
  if ((g[0] & 0xffc0) === 0xfec0) return false;
  if ((g[0] & 0xff00) === 0xff00) return false;
  // Local-use NAT64 (64:ff9b:1::/48), Teredo (2001::/32), documentation (2001:db8::/32), and discard (100::/64)
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0x0001) return false;
  if (g[0] === 0x2001 && (g[1] === 0x0000 || g[1] === 0x0db8)) return false;
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return false;
  return true;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return true;
  }
  return false;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  hellip: "\u2026",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
  middot: "\u00B7",
  bull: "\u2022",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      if (Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
        return String.fromCodePoint(code);
      }
      return match;
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      if (Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
        return String.fromCodePoint(code);
      }
      return match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function normalizeTitle(raw: string): string | null {
  const decoded = decodeHtmlEntities(raw)
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!decoded) return null;
  const trimmed = [...decoded].slice(0, MAX_TITLE_LENGTH).join("").trim();
  return trimmed || null;
}

function stripIgnoredHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<script\b[^>]*>[\s\S]*?(?:<\/script\s*>|$)/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?(?:<\/style\s*>|$)/gi, "")
    .replace(/<svg\b[^>]*>[\s\S]*?(?:<\/svg\s*>|$)/gi, "")
    .replace(/<template\b[^>]*>[\s\S]*?(?:<\/template\s*>|$)/gi, "")
    .replace(/<noscript\b[^>]*>[\s\S]*?(?:<\/noscript\s*>|$)/gi, "");
}

function parseTagAttrs(tag: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const attr of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
    attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4] ?? "");
  }
  return attrs;
}

function toCompareKey(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

function domainStem(hostname: string): string | null {
  const labels = hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^(?:www|m|mobile)\./, "")
    .split(".")
    .filter(Boolean);
  if (labels.length < 2) return labels[0] ?? null;
  const last = labels[labels.length - 1];
  const secondLast = labels[labels.length - 2];
  // Handle common two-part public suffixes like .co.uk, .com.au, .org.uk.
  if (labels.length >= 3 && last.length === 2 && /^(?:co|com|org|net|gov|edu|ac)$/.test(secondLast)) {
    return labels[labels.length - 3];
  }
  return secondLast;
}

function buildSiteNameKeys(siteNames: string[], url?: URL): Set<string> {
  const keys = new Set<string>();
  for (const name of siteNames) {
    const key = toCompareKey(name);
    if (key) keys.add(key);
  }
  if (url) {
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    const hostKey = toCompareKey(host);
    if (hostKey) keys.add(hostKey);
    const bareHost = host.replace(/^(?:www|m|mobile)\./, "");
    const bareKey = toCompareKey(bareHost);
    if (bareKey) keys.add(bareKey);
    const stem = domainStem(host);
    if (stem && stem.length >= 2) {
      const stemKey = toCompareKey(stem);
      if (stemKey) keys.add(stemKey);
    }
  }
  return keys;
}

function isSiteNameOnly(candidate: string, siteKeys: Set<string>): boolean {
  const key = toCompareKey(candidate);
  return Boolean(key) && siteKeys.has(key);
}

const TITLE_SEPARATOR_PATTERN = /\s+(?:\||—|–|-|·|•|»|\/)\s+|:\s+/;
const LEADING_SEPARATOR_PATTERN = /^(?:\s*(?:\||—|–|-|·|•|»|:|\/)\s+)/;
const TRAILING_SEPARATOR_PATTERN = /(?:\s+(?:\||—|–|-|·|•|»|\/)\s*|\s*:\s*)$/;

function startsWithSiteName(candidate: string, siteKeys: Set<string>): boolean {
  if (!siteKeys.size) return false;
  const parts = candidate.split(TITLE_SEPARATOR_PATTERN);
  return parts.length > 1 && isSiteNameOnly(parts[0], siteKeys);
}

function isCleanSubsetOfHtmlTitle(meta: string, htmlTitle: string, siteKeys: Set<string>): boolean {
  const metaNorm = meta.toLowerCase();
  const htmlNorm = htmlTitle.toLowerCase();
  if (metaNorm === htmlNorm) return true;
  if (isSiteNameOnly(meta, siteKeys)) return false;

  if (htmlNorm.startsWith(metaNorm)) {
    const remainder = htmlTitle.slice(meta.length);
    if (LEADING_SEPARATOR_PATTERN.test(remainder)) return true;
  }
  if (htmlNorm.endsWith(metaNorm)) {
    const prefix = htmlTitle.slice(0, htmlTitle.length - meta.length);
    if (TRAILING_SEPARATOR_PATTERN.test(prefix)) {
      const leading = prefix.replace(TRAILING_SEPARATOR_PATTERN, "").trim();
      if (leading && isSiteNameOnly(leading, siteKeys)) return true;
    }
  }
  return false;
}

function pickLastSpecific(candidates: string[], siteKeys: Set<string>): string | null {
  for (let i = candidates.length - 1; i >= 0; i--) {
    if (!isSiteNameOnly(candidates[i], siteKeys)) return candidates[i];
  }
  return candidates.length ? candidates[candidates.length - 1] : null;
}

function extractTitleCandidates(cleaned: string, url?: URL): {
  title: string | null;
  siteKeys: Set<string>;
} {
  const siteNames: string[] = [];
  const ogTitles: string[] = [];
  const twitterTitles: string[] = [];
  const metaTitles: string[] = [];
  const htmlTitles: string[] = [];

  for (const match of cleaned.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const attrs = parseTagAttrs(match[0]);
    const prop = (attrs.get("property") ?? attrs.get("name") ?? "").toLowerCase();
    const content = attrs.get("content");
    if (!content) continue;
    const clean = normalizeTitle(content);
    if (!clean) continue;

    if (prop === "og:site_name" || prop === "application-name") siteNames.push(clean);
    else if (prop === "og:title") ogTitles.push(clean);
    else if (prop === "twitter:title") twitterTitles.push(clean);
    else if (prop === "title") metaTitles.push(clean);
  }

  for (const match of cleaned.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/gi)) {
    const clean = normalizeTitle(match[1]);
    if (clean) htmlTitles.push(clean);
  }

  const siteKeys = buildSiteNameKeys(siteNames, url);
  const htmlTitle = pickLastSpecific(htmlTitles, siteKeys);
  const ogTitle = pickLastSpecific(ogTitles, siteKeys);
  const twitterTitle = pickLastSpecific(twitterTitles, siteKeys);
  const metaTitle = pickLastSpecific(metaTitles, siteKeys);

  const metaOrdered = [ogTitle, twitterTitle, metaTitle].filter((v): v is string => Boolean(v));
  const metaBest = metaOrdered.find((v) => !isSiteNameOnly(v, siteKeys)) ?? metaOrdered[0] ?? null;

  const isSubpage = Boolean(url && url.pathname !== "/" && url.pathname !== "");

  let chosen: string | null = null;
  if (!htmlTitle) {
    chosen = metaBest;
  } else if (!metaBest) {
    chosen = htmlTitle;
  } else if (isSiteNameOnly(htmlTitle, siteKeys) && !isSiteNameOnly(metaBest, siteKeys)) {
    chosen = metaBest;
  } else if (isSiteNameOnly(metaBest, siteKeys) && !isSiteNameOnly(htmlTitle, siteKeys)) {
    chosen = htmlTitle;
  } else if (isCleanSubsetOfHtmlTitle(metaBest, htmlTitle, siteKeys)) {
    chosen = metaBest;
  } else if (isSubpage && startsWithSiteName(htmlTitle, siteKeys) && !startsWithSiteName(metaBest, siteKeys)) {
    chosen = metaBest;
  } else if (startsWithSiteName(metaBest, siteKeys) && !startsWithSiteName(htmlTitle, siteKeys)) {
    chosen = htmlTitle;
  } else {
    chosen = htmlTitle;
  }

  // If a subpage only declared the website's own name as its title, fall back to a non-site <h1> heading when present.
  if (chosen && isSubpage && isSiteNameOnly(chosen, siteKeys)) {
    for (const match of cleaned.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/gi)) {
      const heading = normalizeTitle(match[1].replace(/<[^>]+>/g, " "));
      if (heading && heading.length >= 2 && !isSiteNameOnly(heading, siteKeys)) {
        return { title: heading, siteKeys };
      }
    }
  }

  return { title: chosen, siteKeys };
}

/**
 * Extracts a plain-text page title from an HTML document.
 * Prefers the page-specific title over site-wide default og:title tags, supports React/Next.js streamed titles,
 * and falls back cleanly when <title> is only the site's name.
 */
export function extractPageTitle(html: string, url?: URL): string | null {
  return extractTitleCandidates(stripIgnoredHtml(html), url).title;
}

const AUTH_GATE_PATH_PATTERN =
  /(?:^|\/)(?:login|log-in|signin|sign-in|authwall|account-verification|verify|verification|checkpoint|challenge|captcha|robot-check|bot-check)(?:\/|$)/i;

const CHALLENGE_TITLE_PATTERN =
  /^(?:just a moment\.{0,3}|attention required!?.*|access denied|access to this page has been denied|verify you are human|are you a robot\??|robot or human\??|human verification|security check|checking your browser\.{0,3}|one more step|please wait\.{0,3}|ddos-guard|pardon our interruption|log ?in|sign ?in)$/i;

const IGNORED_SLUG_SEGMENTS = new Set([
  "p", "dp", "gp", "s", "v", "r", "u", "t", "b", "m", "gz", "web", "app",
  "en", "es", "ar", "br", "mx", "us", "uk", "fr", "de", "it", "pt",
  "item", "items", "product", "products", "article", "articles", "post", "posts",
  "page", "pages", "doc", "docs", "wiki", "watch", "place", "places", "maps",
  "questions", "comments", "status", "rooms", "listing", "listings",
  "detail", "details", "view", "show", "index", "home",
]);

const UUID_SEGMENT_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isAuthOrChallengeRedirect(originalUrl: URL, nextUrl: URL): boolean {
  return AUTH_GATE_PATH_PATTERN.test(nextUrl.pathname) && !AUTH_GATE_PATH_PATTERN.test(originalUrl.pathname);
}

function isChallengeTitle(title: string): boolean {
  return CHALLENGE_TITLE_PATTERN.test(title.trim());
}

/**
 * Derives a readable page title from a descriptive URL path slug (e.g. product or article slugs)
 * when the site diverts server-side fetches to an auth/verification wall or returns only its bare website name.
 */
export function extractTitleFromUrlSlug(url: URL): string | null {
  const rawSegments = url.pathname.split("/").filter(Boolean);
  for (let i = rawSegments.length - 1; i >= 0; i--) {
    const rawSegment = rawSegments[i];
    if (!rawSegment || rawSegment.startsWith("@")) continue;

    let decoded: string;
    try {
      decoded = decodeURIComponent(rawSegment);
    } catch {
      decoded = rawSegment;
    }
    const withoutExt = decoded.replace(/\.(?:html?|php|aspx?|jsp)$/i, "").trim();
    if (!withoutExt || UUID_SEGMENT_PATTERN.test(withoutExt)) continue;
    if (IGNORED_SLUG_SEGMENTS.has(withoutExt.toLowerCase())) continue;

    // Strip trailing marketplace-style code markers like "-_JM" before tokenizing.
    const cleanedSegment = withoutExt.replace(/[-_]+_[A-Z]{1,3}$/, "");
    const usePlusAsSpace = cleanedSegment.includes("+") && !cleanedSegment.includes("-");
    const tokens = (usePlusAsSpace ? cleanedSegment.replace(/\+/g, " ") : cleanedSegment)
      .split(/[-_\s]+/)
      .filter(Boolean);

    // Drop leading listing/article IDs (e.g. "MLA", "735450144", or "11227809").
    while (tokens.length > 0) {
      const first = tokens[0];
      const second = tokens[1];
      if (/^[A-Z]{2,4}$/.test(first) && second && /^\d{4,}$/.test(second)) {
        tokens.splice(0, 2);
        continue;
      }
      if (/^[A-Z]{2,4}\d{4,}$/.test(first) || /^\d{3,}$/.test(first)) {
        tokens.shift();
        continue;
      }
      break;
    }

    // Drop trailing opaque IDs, SKUs, or hex hashes (e.g. "7ca2f9a7c7d0", "00263850", "JM").
    while (tokens.length > 0) {
      const last = tokens[tokens.length - 1];
      if (
        /^\d{5,}$/.test(last)
        || (/^[0-9a-f]{7,}$/i.test(last) && /\d/.test(last) && /[a-f]/i.test(last))
        || (/^[A-Z]{1,3}$/.test(last) && tokens.length > 2 && tokens.slice(0, -1).some((tok) => /[a-z]/.test(tok)))
      ) {
        tokens.pop();
        continue;
      }
      break;
    }

    const alphaWords = tokens.filter((tok) => /\p{L}{2,}/u.test(tok));
    if (alphaWords.length < 2) continue;

    const joined = tokens.join(" ").trim();
    if (joined.length < 4) continue;

    const hasUppercase = /\p{Lu}/u.test(joined);
    const formatted = hasUppercase ? joined : `${joined[0].toLocaleUpperCase()}${joined.slice(1)}`;
    const normalized = normalizeTitle(formatted);
    if (normalized) return normalized;
  }
  return null;
}

function parseIconSize(raw: string | undefined): number {
  if (!raw) return 32;
  const match = raw.match(/(\d+)\s*x\s*(\d+)/i);
  if (!match) return 32;
  return Number.parseInt(match[1], 10) || 32;
}

/**
 * Extracts prioritized raster favicon candidates from an HTML head, plus origin `/favicon.ico` fallback.
 * Skips SVG icon links so only compact raster icons are fetched.
 */
export function extractIconUrls(html: string, baseUrl: URL): string[] {
  const cleaned = stripIgnoredHtml(html);
  const headEnd = cleaned.search(/<\/head\s*>/i);
  const region = headEnd !== -1 ? cleaned.slice(0, headEnd) : cleaned;

  const found: { url: string; priority: number }[] = [];
  for (const match of region.matchAll(/<link\b(?:"[^"]*"|'[^']*'|[^>"'])*>/gi)) {
    const attrs = parseTagAttrs(match[0]);
    const relTokens = (attrs.get("rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const isStandardIcon = relTokens.includes("icon");
    const isAppleTouch = relTokens.includes("apple-touch-icon") || relTokens.includes("apple-touch-icon-precomposed");
    if (!isStandardIcon && !isAppleTouch) continue;

    const href = decodeHtmlEntities((attrs.get("href") ?? "").trim());
    if (!href) continue;

    const type = (attrs.get("type") ?? "").toLowerCase();
    if (type.includes("svg")) continue;

    let resolved: URL;
    try {
      resolved = new URL(href, baseUrl);
    } catch {
      continue;
    }
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") continue;
    if (resolved.pathname.toLowerCase().endsWith(".svg")) continue;

    const size = parseIconSize(attrs.get("sizes"));
    // Prefer standard icons sized close to 32px, then other standard icons, then apple-touch-icon.
    const sizePenalty = Math.abs(size - 32);
    const priority = (isStandardIcon ? 0 : 1000) + sizePenalty;
    found.push({ url: resolved.href, priority });
  }

  found.sort((a, b) => a.priority - b.priority);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const entry of found) {
    if (!seen.has(entry.url)) {
      seen.add(entry.url);
      unique.push(entry.url);
    }
    if (unique.length >= MAX_ICON_CANDIDATES) break;
  }

  const fallback = `${baseUrl.origin}/favicon.ico`;
  if (!seen.has(fallback) && unique.length < MAX_ICON_CANDIDATES) {
    unique.push(fallback);
  }
  return unique;
}

/** Detects a safe raster image MIME type solely from magic bytes (rejects SVG and non-image payloads). */
export function detectSafeImageMime(bytes: Uint8Array): SafeIconMime | null {
  if (bytes.length < 4) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // ICO: 00 00 01 00
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return "image/x-icon";
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // GIF87a / GIF89a
  if (
    bytes.length >= 6
    && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38
    && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function headerValue(headers: Record<string, string | string[] | undefined>, key: string): string {
  const value = headers[key] ?? headers[key.toLowerCase()];
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function decodeHtmlBytes(bytes: Uint8Array, contentType: string): string {
  const charsetMatch = contentType.match(/charset\s*=\s*["']?([^;"'\s]+)/i);
  const label = charsetMatch?.[1]?.trim().toLowerCase();
  if (label && label !== "utf-8" && label !== "utf8") {
    try {
      return new TextDecoder(label, { fatal: false }).decode(bytes);
    } catch {
      // Unsupported charset label: fall back to UTF-8.
    }
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

const defaultLookup: LookupFn = async (hostname) => {
  const cleaned = hostname.replace(/^\[|\]$/g, "");
  if (isIPv4(cleaned)) return [{ address: cleaned, family: 4 }];
  if (isIPv6(cleaned)) return [{ address: cleaned, family: 6 }];
  const entries = await dns.lookup(cleaned, { all: true, verbatim: true });
  return entries.map((entry) => ({ address: entry.address, family: entry.family === 6 ? 6 : 4 }));
};

const defaultRequest: RequestFn = ({ url, resolved, timeoutMs, signal, accept }) =>
  new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    // Pin the socket connection to the already-validated IP address to prevent DNS rebinding.
    const lookup = (
      _hostname: string,
      options: { all?: boolean } | ((err: NodeJS.ErrnoException | null, address: string, family: number) => void),
      callback?: (err: NodeJS.ErrnoException | null, address: unknown, family?: number) => void,
    ) => {
      if (typeof options === "function") {
        options(null, resolved.address, resolved.family);
        return;
      }
      if (!callback) return;
      if (options?.all) {
        callback(null, [{ address: resolved.address, family: resolved.family }]);
      } else {
        callback(null, resolved.address, resolved.family);
      }
    };

    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        lookup: lookup as unknown as http.RequestOptions["lookup"],
        servername: url.protocol === "https:" && !isIPv4(url.hostname) && !isIPv6(url.hostname.replace(/^\[|\]$/g, ""))
          ? url.hostname
          : undefined,
        headers: {
          "user-agent": "Papelito/1.0 (+https://papelito.app)",
          accept: accept ?? "text/html, application/xhtml+xml;q=0.9",
          "accept-language": "en, *;q=0.5",
          "accept-encoding": accept ? "identity" : "gzip, deflate, br",
          connection: "close",
        },
        signal,
      },
      (res) => {
        resolve({
          statusCode: res.statusCode ?? 0,
          headers: res.headers,
          body: res,
          abort: () => {
            res.destroy();
            req.destroy();
          },
        });
      },
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error("Request timed out"));
    });
    req.on("error", reject);
    req.end();
  });

/**
 * Fetches a public web page's HTML title safely:
 * - Allows only http/https without embedded credentials.
 * - Resolves DNS and blocks loopback, private, link-local, and metadata addresses before and after every redirect.
 * - Pins the outbound connection to the validated IP, sends no cookies/credentials, and caps time and bytes read.
 */
export async function fetchPageTitle(
  rawUrl: string,
  deps: {
    lookup?: LookupFn;
    request?: RequestFn;
    timeoutMs?: number;
    maxBytes?: number;
    maxRedirects?: number;
  } = {},
): Promise<TitleFetchResult> {
  const lookup = deps.lookup ?? defaultLookup;
  const request = deps.request ?? defaultRequest;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = deps.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = deps.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

  let currentUrl: URL;
  try {
    currentUrl = new URL(rawUrl);
  } catch {
    return { status: "permanent" };
  }

  const originalUrl = currentUrl;
  let hitAuthGate = false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const deadline = Date.now() + timeoutMs;

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      if (currentUrl.protocol !== "http:" && currentUrl.protocol !== "https:") {
        return { status: "permanent" };
      }
      if (currentUrl.username || currentUrl.password || isBlockedHostname(currentUrl.hostname)) {
        return { status: "permanent" };
      }

      let addresses: ResolvedAddress[];
      try {
        addresses = await lookup(currentUrl.hostname);
      } catch {
        return { status: "retryable" };
      }
      if (!addresses.length || addresses.some((entry) => !isPublicIp(entry.address))) {
        return { status: "permanent" };
      }

      const remaining = deadline - Date.now();
      if (remaining <= 0) return { status: "retryable" };

      let response: HttpResponseLike;
      try {
        response = await request({
          url: currentUrl,
          resolved: addresses[0],
          timeoutMs: remaining,
          signal: controller.signal,
        });
      } catch {
        return { status: "retryable" };
      }

      if (REDIRECT_STATUSES.has(response.statusCode)) {
        const location = headerValue(response.headers, "location");
        response.abort();
        if (!location || hop === maxRedirects) return { status: "permanent" };
        try {
          const nextUrl = new URL(location, currentUrl);
          if (isAuthOrChallengeRedirect(originalUrl, nextUrl)) {
            hitAuthGate = true;
          }
          currentUrl = nextUrl;
        } catch {
          return { status: "permanent" };
        }
        continue;
      }

      if (response.statusCode >= 500 || response.statusCode === 429 || response.statusCode === 408) {
        response.abort();
        return { status: "retryable" };
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.abort();
        return { status: "permanent" };
      }

      const contentType = headerValue(response.headers, "content-type").toLowerCase();
      const mime = contentType.split(";")[0]?.trim() ?? "";
      if (mime !== "text/html" && mime !== "application/xhtml+xml") {
        response.abort();
        return { status: "permanent" };
      }

      const encoding = headerValue(response.headers, "content-encoding").trim().toLowerCase();
      let stream: AsyncIterable<Buffer | Uint8Array> = response.body;
      let decompressor: zlib.Gunzip | zlib.Inflate | zlib.BrotliDecompress | null = null;
      if (encoding === "gzip" || encoding === "x-gzip") {
        decompressor = zlib.createGunzip();
      } else if (encoding === "deflate") {
        decompressor = zlib.createInflate();
      } else if (encoding === "br") {
        decompressor = zlib.createBrotliDecompress();
      }
      if (decompressor) {
        const source = Readable.from(response.body);
        source.on("error", () => {});
        decompressor.on("error", () => {});
        source.pipe(decompressor);
        stream = decompressor;
      }

      const stopReading = () => {
        if (decompressor) decompressor.destroy();
        response.abort();
      };

      const chunks: Buffer[] = [];
      let total = 0;
      let bodyDeadlineBytes: number | null = null;
      try {
        for await (const rawChunk of stream) {
          const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
          const cap = bodyDeadlineBytes !== null ? Math.min(maxBytes, bodyDeadlineBytes) : maxBytes;
          const room = cap - total;
          if (room <= 0) {
            stopReading();
            break;
          }
          const slice = chunk.length > room ? chunk.subarray(0, room) : chunk;
          chunks.push(slice);
          total += slice.length;

          if (total >= cap) {
            stopReading();
            break;
          }

          const preview = Buffer.concat(chunks).toString("latin1");
          if (bodyDeadlineBytes === null && /<\/head\s*>/i.test(preview)) {
            const cleaned = stripIgnoredHtml(preview);
            if (/<\/head\s*>/i.test(cleaned)) {
              const { title: previewTitle, siteKeys } = extractTitleCandidates(cleaned, currentUrl);
              if (previewTitle && !isSiteNameOnly(previewTitle, siteKeys)) {
                stopReading();
                break;
              }
              // Head had no page-specific title (e.g. React/Next.js streaming metadata): read a bounded slice of body.
              bodyDeadlineBytes = total + POST_HEAD_BODY_BUDGET;
            }
          } else if (bodyDeadlineBytes !== null) {
            const cleaned = stripIgnoredHtml(preview);
            const { title: previewTitle, siteKeys } = extractTitleCandidates(cleaned, currentUrl);
            if ((previewTitle && !isSiteNameOnly(previewTitle, siteKeys)) || /<\/body\s*>/i.test(cleaned)) {
              stopReading();
              break;
            }
          }
        }
      } catch {
        // Ignore stream errors caused by our own early abort once we already collected bytes.
        if (!chunks.length) return { status: "retryable" };
      }

      const html = decodeHtmlBytes(Buffer.concat(chunks), contentType);
      const cleaned = stripIgnoredHtml(html);
      const iconCandidates = extractIconUrls(html, currentUrl);
      const icon = await fetchSiteIcon(iconCandidates, {
        lookup,
        request,
        timeoutMs: Math.min(DEFAULT_ICON_TIMEOUT_MS, Math.max(500, deadline - Date.now())),
      });

      let title: string | null;
      if (hitAuthGate) {
        // Diverted to an auth/verification wall: ignore the gate page's title and try the original URL's slug.
        title = extractTitleFromUrlSlug(originalUrl);
      } else {
        const extracted = extractTitleCandidates(cleaned, currentUrl);
        const siteKeys = new Set([...extracted.siteKeys, ...buildSiteNameKeys([], originalUrl)]);
        const isSubpage = originalUrl.pathname !== "/" && originalUrl.pathname !== "";
        if (extracted.title && isChallengeTitle(extracted.title)) {
          title = extractTitleFromUrlSlug(originalUrl);
        } else if (extracted.title && isSubpage && isSiteNameOnly(extracted.title, siteKeys)) {
          title = extractTitleFromUrlSlug(originalUrl) ?? extracted.title;
        } else {
          title = extracted.title;
        }
      }

      if (title) return icon ? { status: "ok", title, icon } : { status: "ok", title };
      return icon ? { status: "empty", icon } : { status: "empty" };
    }
    return { status: "permanent" };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSingleIcon(
  rawUrl: string,
  {
    lookup,
    request,
    deadline,
    maxBytes,
    maxRedirects,
    signal,
  }: {
    lookup: LookupFn;
    request: RequestFn;
    deadline: number;
    maxBytes: number;
    maxRedirects: number;
    signal: AbortSignal;
  },
): Promise<string | null> {
  let currentUrl: URL;
  try {
    currentUrl = new URL(rawUrl);
  } catch {
    return null;
  }

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (currentUrl.protocol !== "http:" && currentUrl.protocol !== "https:") return null;
    if (currentUrl.username || currentUrl.password || isBlockedHostname(currentUrl.hostname)) return null;

    let addresses: ResolvedAddress[];
    try {
      addresses = await lookup(currentUrl.hostname);
    } catch {
      return null;
    }
    if (!addresses.length || addresses.some((entry) => !isPublicIp(entry.address))) return null;

    const remaining = deadline - Date.now();
    if (remaining <= 0) return null;

    let response: HttpResponseLike;
    try {
      response = await request({
        url: currentUrl,
        resolved: addresses[0],
        timeoutMs: remaining,
        signal,
        accept: "image/png, image/x-icon, image/webp, image/gif, image/jpeg, */*;q=0.5",
      });
    } catch {
      return null;
    }
    if (!response) return null;

    if (REDIRECT_STATUSES.has(response.statusCode)) {
      const location = headerValue(response.headers, "location");
      response.abort();
      if (!location || hop === maxRedirects) return null;
      try {
        currentUrl = new URL(location, currentUrl);
      } catch {
        return null;
      }
      continue;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      response.abort();
      return null;
    }

    const declaredLength = Number.parseInt(headerValue(response.headers, "content-length"), 10);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      response.abort();
      return null;
    }

    const chunks: Buffer[] = [];
    let total = 0;
    let oversized = false;
    try {
      for await (const rawChunk of response.body) {
        const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
        total += chunk.length;
        if (total > maxBytes) {
          oversized = true;
          response.abort();
          break;
        }
        chunks.push(chunk);
      }
    } catch {
      return null;
    }
    if (oversized || total === 0) return null;

    const bytes = Buffer.concat(chunks);
    const mime = detectSafeImageMime(bytes);
    if (!mime) return null;
    return `data:${mime};base64,${bytes.toString("base64")}`;
  }
  return null;
}

/** Safely fetches the first valid, compact raster site icon from a prioritized list of candidate URLs. */
export async function fetchSiteIcon(
  candidates: string[],
  deps: {
    lookup?: LookupFn;
    request?: RequestFn;
    timeoutMs?: number;
    maxBytes?: number;
    maxRedirects?: number;
  } = {},
): Promise<string | null> {
  if (!candidates.length) return null;
  const lookup = deps.lookup ?? defaultLookup;
  const request = deps.request ?? defaultRequest;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_ICON_TIMEOUT_MS;
  const maxBytes = deps.maxBytes ?? DEFAULT_ICON_MAX_BYTES;
  const maxRedirects = deps.maxRedirects ?? DEFAULT_ICON_MAX_REDIRECTS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const deadline = Date.now() + timeoutMs;

  try {
    for (const candidate of candidates.slice(0, MAX_ICON_CANDIDATES)) {
      if (deadline - Date.now() <= 0) return null;
      const icon = await fetchSingleIcon(candidate, {
        lookup,
        request,
        deadline,
        maxBytes,
        maxRedirects,
        signal: controller.signal,
      });
      if (icon) return icon;
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
