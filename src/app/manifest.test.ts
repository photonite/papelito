import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("manifest", () => {
  const m = manifest();

  it("installs as a standalone Papelito app rooted at the site", () => {
    expect(m).toMatchObject({
      id: "/",
      name: "Papelito",
      short_name: "Papelito",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#ece6d8",
      theme_color: "#ece6d8",
    });
  });

  it("has 192 and 512 icons and a maskable one, all present in public/", () => {
    expect(m.icons?.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
    for (const icon of m.icons ?? []) expect(fs.existsSync(path.join(process.cwd(), "public", icon.src))).toBe(true);
  });
});
