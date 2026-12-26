// First-load JS and CSS per route, gzipped, from a saved `next analyze` snapshot.
// Usage: npx next analyze --output --snapshot <name> && node scripts/bundle-size.mjs <name> [--top <route>]
import { execFileSync } from "node:child_process";

const ROUTES = ["/", "/b/[id]", "/t/[id]", "/login"];
const args = process.argv.slice(2);
const snapshot = args[0] ?? "latest";
const topRoute = args.includes("--top") ? args[args.indexOf("--top") + 1] : null;

const exportArgs = ["next", "analyze", "export", ...(snapshot === "latest" ? [] : ["--snapshot", snapshot])];
const lines = execFileSync("npx", exportArgs, { encoding: "utf8", maxBuffer: 1 << 30 }).split("\n");

const chunksByRoute = new Map(); // route -> Set of client chunk files loaded before any dynamic import
const partsByFile = new Map(); // chunk file -> [{ source, compressed }]
const seenParts = new Set();
for (const line of lines) {
  if (!line) continue;
  const r = JSON.parse(line);
  if (r.type === "group" && r.kind !== "async") {
    // Bootstrap and render-dependent groups load with the page; "async" groups are dynamic imports, loaded later.
    const set = chunksByRoute.get(r.route) ?? new Set();
    for (const o of r.outputs) if (o.startsWith("[client-fs]")) set.add(o);
    chunksByRoute.set(r.route, set);
  } else if (r.type === "part" && r.filename.startsWith("[client-fs]") && !seenParts.has(`${r.filename}|${r.source_path}`)) {
    // The same chunk is listed once per route that loads it; count each part once.
    seenParts.add(`${r.filename}|${r.source_path}`);
    const list = partsByFile.get(r.filename) ?? [];
    list.push({ source: r.source_path, compressed: r.compressed_size });
    partsByFile.set(r.filename, list);
  }
}

// The analyzer writes no chunk files, so a chunk's size is the sum of its parts, each gzipped on its own (a slight overcount).
const gz = (file) => (partsByFile.get(file) ?? []).reduce((n, p) => n + p.compressed, 0);
const kb = (n) => `${(n / 1024).toFixed(1)}K`;

if (topRoute) {
  const bySource = new Map();
  for (const file of chunksByRoute.get(topRoute) ?? []) {
    if (!file.endsWith(".js")) continue;
    for (const p of partsByFile.get(file) ?? []) bySource.set(p.source, (bySource.get(p.source) ?? 0) + p.compressed);
  }
  for (const [source, size] of [...bySource].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(kb(size).padStart(8), source);
} else {
  console.log("| Route | First-load JS (gzip) | CSS (gzip) |\n|---|---|---|");
  for (const route of ROUTES) {
    const files = [...(chunksByRoute.get(route) ?? [])];
    const sum = (ext) => files.filter((f) => f.endsWith(ext)).reduce((n, f) => n + gz(f), 0);
    console.log(`| \`${route}\` | ${kb(sum(".js"))} | ${kb(sum(".css"))} |`);
  }
}
