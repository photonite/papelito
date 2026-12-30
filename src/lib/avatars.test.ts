import { expect, test } from "vitest";
import { avatar } from "coquena-avatars";
import face from "coquena-avatars/face";
import { ANIMALS, COLORS, choiceValue, chosenOrigami, currentChoice, googlePhoto, origamiPath, ownOrigami, parseChoice, seededOrigami } from "./avatars";

test("names every animal and color the library draws", () => {
  expect([...ANIMALS].sort()).toEqual(Object.keys(face).sort());
  expect([...COLORS]).toEqual(Object.keys(face.puma.colors));
});

test("knows which animal and color the library draws for every numbered avatar", () => {
  for (let n = 0; n < 256; n++) {
    const { animal, color } = seededOrigami(n);
    expect(avatar(0, { variant: { [animal]: face[animal] }, color }), `seed ${n}`).toBe(avatar(n, { variant: face }));
  }
});

test("reads back only choices it can draw", () => {
  expect(parseChoice("photo")).toBe("photo");
  expect(parseChoice("puma:red")).toEqual({ animal: "puma", color: "red" });
  expect(parseChoice("gato-andino:original")).toEqual({ animal: "gato-andino", color: "original" });
  for (const bad of ["dragon:red", "puma:pink", "puma", "puma:red:x", "", ":red", 7, null, undefined, { animal: "puma" }]) {
    expect(parseChoice(bad), String(bad)).toBeNull();
  }
  expect(choiceValue({ animal: "puma", color: "red" })).toBe("puma:red");
  expect(choiceValue("photo")).toBe("photo");
});

test("starts the picker from what the person is shown as", () => {
  expect(currentChoice("origami:puma:red", true)).toEqual({ animal: "puma", color: "red" });
  expect(currentChoice("origami:42", false)).toEqual(seededOrigami(42));
  expect(currentChoice("https://lh3.googleusercontent.com/a/x", true)).toBe("photo");
  expect(chosenOrigami("origami:dragon:red")).toBeNull();
  expect(origamiPath({ animal: "puma", color: "red" })).toBe("/avatars/puma.red.svg");
});

test("finds the Google photo, and the animal the database gives an account", () => {
  expect(googlePhoto({ avatar_url: "https://lh3.googleusercontent.com/a/x" })).toBe("https://lh3.googleusercontent.com/a/x");
  expect(googlePhoto({ picture: "https://lh3.googleusercontent.com/a/y" })).toBe("https://lh3.googleusercontent.com/a/y");
  expect(googlePhoto({ avatar_url: "https://tracker.test/x.png" })).toBeNull();
  expect(googlePhoto(undefined)).toBeNull();
  expect(ownOrigami("ca000000-0000-0000-0000-0000000000ff")).toEqual(seededOrigami(255));
});
