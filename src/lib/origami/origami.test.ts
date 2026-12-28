import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANIMALS, COMBINATIONS, origamiSvg, PAPERS } from ".";

const background = (svg: string) => svg.match(/<rect width="64" height="64" fill="(#[0-9a-f]{6})"/)![1];

describe("origamiSvg", () => {
  it("gives the same drawing for the same seed", () => {
    expect(origamiSvg(123)).toBe(origamiSvg(123));
  });

  it("gives a complete SVG for any number", () => {
    for (const seed of [0, 1, 255, 256, 10_000, -1, -257, 2.7, NaN, Infinity]) {
      const svg = origamiSvg(seed);
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 64 64">.*<\/svg>$/);
      expect(svg).toContain("<polygon");
    }
  });

  it("wraps around after every combination", () => {
    expect(origamiSvg(-1)).toBe(origamiSvg(COMBINATIONS - 1));
    expect(origamiSvg(COMBINATIONS + 5)).toBe(origamiSvg(5));
  });

  it("gives each combination its own drawing", () => {
    expect(new Set(Array.from({ length: COMBINATIONS }, (_, n) => origamiSvg(n))).size).toBe(COMBINATIONS);
  });

  it("has 32 animals in 8 papers: the 256 numbers stored for accounts", () => {
    expect(new Set(ANIMALS.map((a) => a.name)).size).toBe(32);
    expect(PAPERS).toHaveLength(8);
    expect(COMBINATIONS).toBe(256);
  });

  it("puts each animal on a pale tint of its own paper", () => {
    for (let n = 0; n < COMBINATIONS; n++) expect(background(origamiSvg(n))).toBe(PAPERS[Math.floor(n / ANIMALS.length)].background);
  });

  it("draws folds without outlines", () => {
    for (let n = 0; n < ANIMALS.length; n++) expect(origamiSvg(n)).not.toMatch(/<polygon[^>]*stroke/);
  });

  it("keeps every point inside the round frame", () => {
    for (const animal of ANIMALS)
      for (const [x, y] of animal.folds.flatMap((f) => f.points))
        expect(Math.hypot(x - 32, y - 32), `${animal.name} ${x},${y}`).toBeLessThanOrEqual(30);
  });

  it("imports nothing from outside the library", () => {
    const dir = new URL(".", import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")))
      expect(readFileSync(new URL(file, dir), "utf8")).not.toMatch(/^\s*import\s/m);
  });
});
