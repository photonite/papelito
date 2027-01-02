import dns from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIPv4, isIPv6 } from "node:net";

const MAX_TITLE_LENGTH = 200;
const DEFAULT_TIMEOUT_MS = 3_000;
const DEFAULT_MAX_BYTES = 64 * 1024;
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

function extractOgTitle(head: string): string | null {
  const metaPattern = /<meta\b[^>]*>/gi;
  for (const match of head.matchAll(metaPattern)) {
    const tag = match[0];
    const attrs = new Map<string, string>();
    for (const attr of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
      const key = attr[1].toLowerCase();
      const value = attr[2] ?? attr[3] ?? attr[4] ?? "";
      attrs.set(key, value);
    }
    const prop = (attrs.get("property") ?? attrs.get("name") ?? "").toLowerCase();
    if (prop === "og:title") {
      const content = attrs.get("content");
      if (content) {
        const clean = normalizeTitle(content);
        if (clean) return clean;
      }
    }
  }
  return null;
}

/** Extracts a plain-text title from an HTML document's head (preferring og:title, falling back to <title>). */
export function extractPageTitle(html: string): string | null {
  // Strip HTML comments so commented-out meta/title tags are ignored.
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
  const headEnd = withoutComments.search(/<\/head\s*>/i);
  const region = headEnd !== -1 ? withoutComments.slice(0, headEnd) : withoutComments;

  const og = extractOgTitle(region);
  if (og) return og;

  const titleMatch = region.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  if (!titleMatch) return null;
  return normalizeTitle(titleMatch[1]);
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
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, "");
  const headEnd = withoutComments.search(/<\/head\s*>/i);
  const region = headEnd !== -1 ? withoutComments.slice(0, headEnd) : withoutComments;

  const found: { url: string; priority: number }[] = [];
  for (const match of region.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    const attrs = new Map<string, string>();
    for (const attr of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)) {
      attrs.set(attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4] ?? "");
    }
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
          "accept-encoding": "identity",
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
          currentUrl = new URL(location, currentUrl);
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

      const chunks: Buffer[] = [];
      let total = 0;
      try {
        for await (const rawChunk of response.body) {
          const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
          const room = maxBytes - total;
          if (room <= 0) {
            response.abort();
            break;
          }
          const slice = chunk.length > room ? chunk.subarray(0, room) : chunk;
          chunks.push(slice);
          total += slice.length;
          // Stop reading as soon as </head> arrives so large pages never waste time or memory.
          const preview = Buffer.concat(chunks).toString("latin1");
          if (/<\/head\s*>/i.test(preview) || total >= maxBytes) {
            response.abort();
            break;
          }
        }
      } catch {
        // Ignore stream errors caused by our own early abort once we already collected bytes.
        if (!chunks.length) return { status: "retryable" };
      }

      const html = decodeHtmlBytes(Buffer.concat(chunks), contentType);
      const title = extractPageTitle(html);
      const iconCandidates = extractIconUrls(html, currentUrl);
      const icon = await fetchSiteIcon(iconCandidates, {
        lookup,
        request,
        timeoutMs: Math.min(DEFAULT_ICON_TIMEOUT_MS, Math.max(500, deadline - Date.now())),
      });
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
