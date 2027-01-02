import zlib from "node:zlib";
import { describe, expect, test, vi } from "vitest";
import {
  decodeHtmlEntities,
  detectSafeImageMime,
  extractIconUrls,
  extractPageTitle,
  extractTitleFromUrlSlug,
  fetchPageTitle,
  fetchSiteIcon,
  isPublicIp,
  type LookupFn,
  type RequestFn,
} from "./fetch-title";
import { isSafeIconDataUri } from "./icon";

function htmlResponse(
  html: string,
  { statusCode = 200, contentType = "text/html; charset=utf-8", extraHeaders = {} }: {
    statusCode?: number;
    contentType?: string;
    extraHeaders?: Record<string, string>;
  } = {},
) {
  const bytes = Buffer.from(html, "utf8");
  const abort = vi.fn();
  return {
    statusCode,
    headers: { "content-type": contentType, ...extraHeaders },
    async *body() {
      yield bytes;
    },
    abort,
  };
}

describe("isPublicIp", () => {
  test.each([
    "93.184.216.34",
    "1.1.1.1",
    "8.8.8.8",
    "2606:2800:220:1:248:1893:25c8:1946",
  ])("allows public address %s", (ip) => {
    expect(isPublicIp(ip)).toBe(true);
  });

  test.each([
    "127.0.0.1",
    "127.0.1.1",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.254",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
    "ff02::1",
    "::ffff:127.0.0.1",
    "::ffff:169.254.169.254",
    "::ffff:10.0.0.5",
    "2001:db8::1",
    "not-an-ip",
  ])("blocks non-public address %s", (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });
});

describe("extractPageTitle", () => {
  test("extracts <title> and decodes HTML entities", () => {
    expect(extractPageTitle("<html><head><title>  Tom &amp; Jerry&#39;s &mdash; Plan &#x1F4CC; </title></head><body></body></html>"))
      .toBe("Tom & Jerry's \u2014 Plan \u{1F4CC}");
  });

  test("prefers og:title over <title>", () => {
    const html = `<html><head>
      <meta content="Floor Plan" property="og:title">
      <title>Floor Plan | Some Site</title>
    </head></html>`;
    expect(extractPageTitle(html)).toBe("Floor Plan");
  });

  test("ignores commented-out titles and caps at 200 characters", () => {
    const long = "a".repeat(250);
    expect(extractPageTitle(`<!-- <title>Wrong</title> --><head><title>${long}</title></head>`)).toBe("a".repeat(200));
  });

  test("returns null for empty or whitespace-only titles", () => {
    expect(extractPageTitle("<html><head><title>   \n\t  </title></head></html>")).toBeNull();
    expect(extractPageTitle("<html><body><h1>No head title</h1></body></html>")).toBeNull();
  });

  test("decodes entities safely without breaking unknown ones", () => {
    expect(decodeHtmlEntities("&lt;script&gt;&unknown;")).toBe("<script>&unknown;");
  });

  test("prefers the page <title> when og:title is only the website name or a site-wide homepage title", () => {
    expect(extractPageTitle(`<html><head>
      <meta property="og:site_name" content="Acme">
      <meta property="og:title" content="Acme">
      <title>Pricing — Acme</title>
    </head></html>`, new URL("https://acme.com/pricing"))).toBe("Pricing — Acme");

    expect(extractPageTitle(`<html><head>
      <meta property="og:title" content="Some Site">
      <title>Floor Plan | Some Site</title>
    </head></html>`)).toBe("Floor Plan | Some Site");

    expect(extractPageTitle(`<html><head>
      <meta property="og:site_name" content="Acme">
      <meta property="og:title" content="Acme — The Best Platform for Teams">
      <title>Getting Started | Acme</title>
    </head></html>`, new URL("https://acme.com/docs/start"))).toBe("Getting Started | Acme");

    expect(extractPageTitle(`<html><head>
      <meta property="og:title" content="The #1 Platform for Teams">
      <title>API Reference | Acme</title>
    </head></html>`, new URL("https://acme.com/docs/api"))).toBe("API Reference | Acme");
  });

  test("uses og:title or twitter:title when <title> is only the site name", () => {
    expect(extractPageTitle(`<html><head>
      <title>Spotify</title>
      <meta property="og:site_name" content="Spotify">
      <meta property="og:title" content="Never Gonna Give You Up">
    </head></html>`, new URL("https://open.spotify.com/track/123"))).toBe("Never Gonna Give You Up");

    expect(extractPageTitle(`<html><head>
      <title>Acme</title>
      <meta name="twitter:title" content="Q3 Roadmap">
    </head></html>`, new URL("https://www.acme.com/roadmap"))).toBe("Q3 Roadmap");
  });

  test("picks later page-specific overrides, ignores SVG/script tags, and handles subpage h1 fallback", () => {
    expect(extractPageTitle(`<html><head>
      <script>const decoy = "</head><title>Wrong</title>";</script>
      <meta property="og:site_name" content="Papelito">
      <meta property="og:title" content="Papelito">
      <meta property="og:title" content="Privacy">
      <title>Privacy · Papelito</title>
    </head><body><svg><title>Logo</title></svg></body></html>`, new URL("https://papelito.app/privacy")))
      .toBe("Privacy");

    expect(extractPageTitle(`<html><head><title>Acme</title></head><body>
      <header><svg><title>Brand Mark</title></svg><h1>Acme</h1></header>
      <main><h1>Getting Started Guide</h1></main>
    </body></html>`, new URL("https://acme.com/docs/start"))).toBe("Getting Started Guide");
  });
});

describe("fetchPageTitle", () => {
  const publicLookup: LookupFn = async () => [{ address: "93.184.216.34", family: 4 }];

  test("returns the parsed title for a public HTML page", async () => {
    const request: RequestFn = vi.fn(async () => {
      const res = htmlResponse("<html><head><title>Packing Guide</title></head><body>Hi</body></html>");
      return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
    });
    expect(await fetchPageTitle("https://example.com/guide", { lookup: publicLookup, request }))
      .toEqual({ status: "ok", title: "Packing Guide" });
  });

  test("blocks non-http schemes, embedded credentials, localhost, and private IPs", async () => {
    const request: RequestFn = vi.fn();
    expect(await fetchPageTitle("javascript:alert(1)", { lookup: publicLookup, request })).toEqual({ status: "permanent" });
    expect(await fetchPageTitle("https://user:pass@example.com/", { lookup: publicLookup, request })).toEqual({ status: "permanent" });
    expect(await fetchPageTitle("http://localhost:3000/secret", { lookup: publicLookup, request })).toEqual({ status: "permanent" });
    expect(await fetchPageTitle("http://169.254.169.254/latest/meta-data", {
      lookup: async () => [{ address: "169.254.169.254", family: 4 }],
      request,
    })).toEqual({ status: "permanent" });
    expect(request).not.toHaveBeenCalled();
  });

  test("follows public redirects and blocks redirects to private addresses", async () => {
    const request: RequestFn = vi.fn()
      .mockResolvedValueOnce({
        statusCode: 302,
        headers: { location: "https://target.example/page" },
        body: (async function* () {})(),
        abort: vi.fn(),
      })
      .mockResolvedValueOnce((() => {
        const res = htmlResponse("<head><title>Landed</title></head>");
        return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
      })());

    expect(await fetchPageTitle("https://short.example/1", { lookup: publicLookup, request }))
      .toEqual({ status: "ok", title: "Landed" });

    const blockedRequest: RequestFn = vi.fn().mockResolvedValueOnce({
      statusCode: 301,
      headers: { location: "http://127.0.0.1/admin" },
      body: (async function* () {})(),
      abort: vi.fn(),
    });
    const mixedLookup: LookupFn = async (host) =>
      host === "127.0.0.1" ? [{ address: "127.0.0.1", family: 4 }] : [{ address: "93.184.216.34", family: 4 }];
    expect(await fetchPageTitle("https://short.example/bad", { lookup: mixedLookup, request: blockedRequest }))
      .toEqual({ status: "permanent" });
    expect(blockedRequest).toHaveBeenCalledTimes(1);
  });

  test("treats non-HTML and 4xx as permanent, 5xx and network errors as retryable", async () => {
    const pdfRequest: RequestFn = async () => ({
      statusCode: 200,
      headers: { "content-type": "application/pdf" },
      body: (async function* () { yield Buffer.from("%PDF-1.7"); })(),
      abort: vi.fn(),
    });
    expect(await fetchPageTitle("https://example.com/doc.pdf", { lookup: publicLookup, request: pdfRequest }))
      .toEqual({ status: "permanent" });

    const notFound: RequestFn = async () => ({
      statusCode: 404,
      headers: { "content-type": "text/html" },
      body: (async function* () { yield Buffer.from("<title>Not Found</title>"); })(),
      abort: vi.fn(),
    });
    expect(await fetchPageTitle("https://example.com/missing", { lookup: publicLookup, request: notFound }))
      .toEqual({ status: "permanent" });

    const serverError: RequestFn = async () => ({
      statusCode: 503,
      headers: { "content-type": "text/html" },
      body: (async function* () {})(),
      abort: vi.fn(),
    });
    expect(await fetchPageTitle("https://example.com/down", { lookup: publicLookup, request: serverError }))
      .toEqual({ status: "retryable" });

    const networkError: RequestFn = async () => { throw new Error("ECONNRESET"); };
    expect(await fetchPageTitle("https://example.com/drop", { lookup: publicLookup, request: networkError }))
      .toEqual({ status: "retryable" });
  });

  test("stops reading once maxBytes or </head> is reached", async () => {
    const abort = vi.fn();
    let chunksYielded = 0;
    const request: RequestFn = async ({ url }) => {
      if (url.pathname === "/favicon.ico") {
        return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
      }
      return {
        statusCode: 200,
        headers: { "content-type": "text/html" },
        body: (async function* () {
          chunksYielded++;
          yield Buffer.from("<html><head><title>Fast</title></head>");
          chunksYielded++;
          yield Buffer.alloc(1024 * 1024, "x");
        })(),
        abort,
      };
    };
    expect(await fetchPageTitle("https://example.com/big", { lookup: publicLookup, request, maxBytes: 4096 }))
      .toEqual({ status: "ok", title: "Fast" });
    expect(chunksYielded).toBe(1);
    expect(abort).toHaveBeenCalled();
  });

  test("fetches and returns a validated raster site icon alongside the page title", async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const request: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname === "/guide") {
        const res = htmlResponse(
          '<html><head><link rel="icon" type="image/svg+xml" href="/logo.svg"><link rel="icon" sizes="32x32" href="/icons/site.png"><title>Packing Guide</title></head></html>',
        );
        return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
      }
      if (url.pathname === "/icons/site.png") {
        return {
          statusCode: 200,
          headers: { "content-type": "image/png" },
          body: (async function* () { yield pngBytes; })(),
          abort: vi.fn(),
        };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });

    const result = await fetchPageTitle("https://example.com/guide", { lookup: publicLookup, request });
    expect(result).toEqual({
      status: "ok",
      title: "Packing Guide",
      icon: `data:image/png;base64,${pngBytes.toString("base64")}`,
    });
    expect(isSafeIconDataUri(result.status === "ok" ? result.icon : null)).toBe(true);
  });

  test("returns the site icon even when the page has no title", async () => {
    const icoBytes = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00]);
    const request: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname === "/blank") {
        const res = htmlResponse("<html><head></head><body>Hello</body></html>");
        return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
      }
      if (url.pathname === "/favicon.ico") {
        return {
          statusCode: 200,
          headers: { "content-type": "image/x-icon" },
          body: (async function* () { yield icoBytes; })(),
          abort: vi.fn(),
        };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });

    expect(await fetchPageTitle("https://example.com/blank", { lookup: publicLookup, request })).toEqual({
      status: "empty",
      icon: `data:image/x-icon;base64,${icoBytes.toString("base64")}`,
    });
  });

  test("reads streamed page titles past </head> when the head only has the site title or no title", async () => {
    const request: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname === "/privacy") {
        return {
          statusCode: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
          body: (async function* () {
            yield Buffer.from("<html><head><title>Example</title></head><body><header>Nav</header>");
            yield Buffer.from('<div hidden id="S:0"><title>Privacy Policy · Example</title></div></body></html>');
          })(),
          abort: vi.fn(),
        };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });

    expect(await fetchPageTitle("https://example.com/privacy", { lookup: publicLookup, request }))
      .toEqual({ status: "ok", title: "Privacy Policy · Example" });
  });

  test("decompresses gzip HTML responses safely", async () => {
    const zipped = zlib.gzipSync(
      Buffer.from("<html><head><title>Compressed Guide — Example</title></head><body>Hello</body></html>"),
    );
    const request: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname === "/zipped") {
        return {
          statusCode: 200,
          headers: { "content-type": "text/html; charset=utf-8", "content-encoding": "gzip" },
          body: (async function* () { yield zipped; })(),
          abort: vi.fn(),
        };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });

    expect(await fetchPageTitle("https://example.com/zipped", { lookup: publicLookup, request }))
      .toEqual({ status: "ok", title: "Compressed Guide — Example" });
  });

  test("ignores auth/verification redirect titles, preserves the site icon, and falls back to a descriptive URL slug", async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
    const request: RequestFn = vi.fn(async ({ url }) => {
      if (url.hostname === "articulo.mercadolibre.com.ar") {
        return {
          statusCode: 302,
          headers: { location: "https://www.mercadolibre.com.ar/gz/account-verification?go=https%3A%2F%2Farticulo.mercadolibre.com.ar%2F" },
          body: (async function* () {})(),
          abort: vi.fn(),
        };
      }
      if (url.pathname === "/gz/account-verification") {
        const res = htmlResponse('<html><head><link rel="icon" href="/icon.png"><title>Mercado Libre</title></head></html>');
        return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
      }
      if (url.pathname === "/icon.png") {
        return {
          statusCode: 200,
          headers: { "content-type": "image/png" },
          body: (async function* () { yield pngBytes; })(),
          abort: vi.fn(),
        };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });

    const result = await fetchPageTitle(
      "https://articulo.mercadolibre.com.ar/MLA-735450144-base-box-cama-6-cajones-2-12-plazas-colchon-200x200-mts-_JM?matt_tool=1",
      { lookup: publicLookup, request },
    );
    expect(result).toEqual({
      status: "ok",
      title: "Base box cama 6 cajones 2 12 plazas colchon 200x200 mts",
      icon: `data:image/png;base64,${pngBytes.toString("base64")}`,
    });

    // When the gated URL has no descriptive slug, keep host (empty) instead of saving "Sign in".
    const opaqueRequest: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname === "/p/C9xYz123/") {
        return {
          statusCode: 302,
          headers: { location: "https://example.com/accounts/login/?next=%2Fp%2FC9xYz123%2F" },
          body: (async function* () {})(),
          abort: vi.fn(),
        };
      }
      if (url.pathname === "/accounts/login/") {
        const res = htmlResponse("<html><head><title>Sign in</title></head></html>");
        return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });
    expect(await fetchPageTitle("https://example.com/p/C9xYz123/", { lookup: publicLookup, request: opaqueRequest }))
      .toEqual({ status: "empty" });
  });

  test("falls back to descriptive URL slug on bot-challenge titles and site-name-only subpages", async () => {
    const mapsRequest: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname.startsWith("/maps/")) {
        const res = htmlResponse('<html><head><meta property="og:site_name" content="Google Maps"><title>Google Maps</title></head></html>');
        return { statusCode: res.statusCode, headers: res.headers, body: res.body(), abort: res.abort };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });
    expect(await fetchPageTitle("https://www.google.com/maps/place/Eiffel+Tower", { lookup: publicLookup, request: mapsRequest }))
      .toEqual({ status: "ok", title: "Eiffel Tower" });

    expect(extractTitleFromUrlSlug(new URL("https://www.mercadolibre.com.ar/colchon-cannon-exclusive-2-plazas/p/MLA19876543")))
      .toBe("Colchon cannon exclusive 2 plazas");
    expect(extractTitleFromUrlSlug(new URL("https://medium.com/@dan_abramov/smart-and-dumb-components-7ca2f9a7c7d0")))
      .toBe("Smart and dumb components");
    expect(extractTitleFromUrlSlug(new URL("https://example.com/items/550e8400-e29b-41d4-a716-446655440000")))
      .toBeNull();
  });
});

describe("site icon helpers", () => {
  const publicLookup: LookupFn = async () => [{ address: "93.184.216.34", family: 4 }];

  test("extractIconUrls prioritizes raster standard icons, skips SVG, and appends /favicon.ico fallback", () => {
    const html = `
      <head>
        <link rel="icon" type="image/svg+xml" href="/mark.svg">
        <link rel="apple-touch-icon" sizes="180x180" href="/apple.png">
        <link rel="shortcut icon" sizes="32x32" href="/img/fav-32.png">
        <link rel="icon" href="javascript:alert(1)">
      </head>
    `;
    expect(extractIconUrls(html, new URL("https://example.com/docs/page"))).toEqual([
      "https://example.com/img/fav-32.png",
      "https://example.com/apple.png",
      "https://example.com/favicon.ico",
    ]);
  });

  test("detectSafeImageMime validates magic bytes and rejects SVG or HTML", () => {
    expect(detectSafeImageMime(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(detectSafeImageMime(Uint8Array.from([0x00, 0x00, 0x01, 0x00]))).toBe("image/x-icon");
    expect(detectSafeImageMime(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectSafeImageMime(Buffer.from("GIF89a"))).toBe("image/gif");
    expect(detectSafeImageMime(Buffer.from("RIFF1234WEBP"))).toBe("image/webp");
    expect(detectSafeImageMime(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
    expect(detectSafeImageMime(Buffer.from("<!doctype html><html></html>"))).toBeNull();
  });

  test("fetchSiteIcon skips private IPs, oversized images, and non-image payloads", async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const request: RequestFn = vi.fn(async ({ url }) => {
      if (url.pathname === "/huge.png") {
        return {
          statusCode: 200,
          headers: { "content-type": "image/png" },
          body: (async function* () { yield Buffer.concat([pngBytes, Buffer.alloc(40 * 1024)]); })(),
          abort: vi.fn(),
        };
      }
      if (url.pathname === "/good.png") {
        return {
          statusCode: 200,
          headers: { "content-type": "image/png" },
          body: (async function* () { yield pngBytes; })(),
          abort: vi.fn(),
        };
      }
      return { statusCode: 404, headers: {}, body: (async function* () {})(), abort: vi.fn() };
    });

    const icon = await fetchSiteIcon(
      ["http://127.0.0.1/secret.png", "https://example.com/huge.png", "https://example.com/good.png"],
      {
        lookup: async (host) =>
          host === "127.0.0.1" ? [{ address: "127.0.0.1", family: 4 }] : publicLookup(host),
        request,
      },
    );
    expect(icon).toBe(`data:image/png;base64,${pngBytes.toString("base64")}`);
    expect(request).toHaveBeenCalledTimes(2);
  });

  test("isSafeIconDataUri accepts only raster base64 data URIs", () => {
    expect(isSafeIconDataUri("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isSafeIconDataUri("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeIconDataUri("https://example.com/favicon.ico")).toBe(false);
    expect(isSafeIconDataUri("javascript:alert(1)")).toBe(false);
  });
});
