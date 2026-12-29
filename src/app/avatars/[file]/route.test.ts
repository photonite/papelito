import { expect, test } from "vitest";
import { ANIMALS, GET, generateStaticParams } from "./route";

const get = (file: string) => GET(new Request(`http://app/avatars/${file}`), { params: Promise.resolve({ file }) });

test("draws every stored animal at build time", () => {
  const files = generateStaticParams().map((p) => p.file);
  expect(files).toHaveLength(ANIMALS);
  expect(files[0]).toBe("0.svg");
  expect(files.at(-1)).toBe("255.svg");
});

test("serves the same origami animal for the same number", async () => {
  const response = await get("42.svg");
  expect(response.headers.get("content-type")).toBe("image/svg+xml");
  const svg = await response.text();
  expect(svg).toMatch(/^<svg /);
  expect(await (await get("42.svg")).text()).toBe(svg);
  expect(await (await get("43.svg")).text()).not.toBe(svg);
});

test.each(["256.svg", "1000.svg", "-1.svg", "42.png", "x.svg"])("%s is not an animal", async (file) => {
  expect((await get(file)).status).toBe(404);
});
