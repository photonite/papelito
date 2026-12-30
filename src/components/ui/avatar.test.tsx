import { beforeEach, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ failed: null as string | null }));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState: () => [state.failed, (value: string | null) => { state.failed = value; }],
}));

import { Avatar } from "./avatar";

beforeEach(() => { state.failed = null; });

const animal = (seed: number) => `/avatars/${seed}.svg`;

test("shows the animal stored on the profile", () => {
  const avatar = Avatar({ name: "Mia", url: "origami:42" });
  expect(avatar.props.src).toBe(animal(42));
  expect(avatar.props["data-testid"]).toBe("avatar-origami");
  expect(avatar.props.alt).toBe("");
});

test("shows the animal the person chose, and a numbered one if it fails to load", () => {
  const url = "origami:puma:red";
  const chosen = Avatar({ name: "Mia", url });
  expect(chosen.props.src).toBe("/avatars/puma.red.svg");
  expect(chosen.props["data-testid"]).toBe("avatar-origami");
  chosen.props.onError();
  expect(Avatar({ name: "Mia", url }).props.src).toMatch(/^\/avatars\/\d{1,3}\.svg$/);
});

test("an unknown animal is never requested", () => {
  expect(Avatar({ name: "Mia", url: "origami:dragon:red" }).props.src).toBe(Avatar({ name: "Mia", url: null }).props.src);
});

test("shows a Google photo, and an animal once it fails to load", () => {
  const url = "https://lh3.googleusercontent.com/photo";
  const photo = Avatar({ name: "Mia Jones", url });
  expect(photo.props.src).toBe(url);
  expect(photo.props["data-testid"]).toBe("avatar-photo");
  photo.props.onError();
  const fallback = Avatar({ name: "Mia Jones", url });
  expect(fallback.props["data-testid"]).toBe("avatar-origami");
  expect(fallback.props.src).toMatch(/^\/avatars\/\d{1,3}\.svg$/);
  expect(Avatar({ name: "Someone else", url }).props.src).toBe(fallback.props.src);
});

test("without a picture, the same name always gets the same animal", () => {
  const a = Avatar({ name: "Mia", url: null });
  expect(a.props["data-testid"]).toBe("avatar-origami");
  expect(Avatar({ name: "Mia", url: null }).props.src).toBe(a.props.src);
});

test("never loads a picture from another site", () => {
  const avatar = Avatar({ name: "Mia", url: "https://tracker.test/pixel.gif" });
  expect(avatar.props.src).toBe(Avatar({ name: "Mia", url: null }).props.src);
});
