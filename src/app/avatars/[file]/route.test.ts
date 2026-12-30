import { expect, test } from "vitest";
import { ANIMALS, GET, generateStaticParams } from "./route";

const get = (file: string) => GET(new Request(`http://app/avatars/${file}`), { params: Promise.resolve({ file }) });

test("draws every stored animal at build time", () => {
  const files = generateStaticParams().map((p) => p.file);
  expect(files).toHaveLength(ANIMALS + 86 * 9);
  expect(files[0]).toBe("0.svg");
  expect(files[ANIMALS - 1]).toBe("255.svg");
  expect(files).toContain("puma.red.svg");
  expect(files).toContain("zorro-gris.original.svg");
});

test("serves the same origami animal for the same number", async () => {
  const response = await get("42.svg");
  expect(response.headers.get("content-type")).toBe("image/svg+xml");
  const svg = await response.text();
  expect(svg).toMatch(/^<svg /);
  expect(await (await get("42.svg")).text()).toBe(svg);
  expect(await (await get("43.svg")).text()).not.toBe(svg);
});

test("serves a chosen animal in its color", async () => {
  const response = await get("puma.red.svg");
  expect(response.headers.get("content-type")).toBe("image/svg+xml");
  expect(response.headers.get("cache-control")).toBe("public, max-age=604800");
  expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'");
  const svg = await response.text();
  expect(svg).toMatch(/^<svg /);
  expect(await (await get("puma.blue.svg")).text()).not.toBe(svg);
});

test.each(["dragon.red.svg", "puma.pink.svg", "puma.svg", "photo.svg", "puma.red.png"])("%s is not an animal", async (file) => {
  expect((await get(file)).status).toBe(404);
});

test.each(["256.svg", "1000.svg", "-1.svg", "42.png", "x.svg"])("%s is not an animal", async (file) => {
  expect((await get(file)).status).toBe(404);
});
