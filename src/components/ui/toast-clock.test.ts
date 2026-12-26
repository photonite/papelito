import { expect, test } from "vitest";
import { TOAST_CAP_MS, TOAST_MS, toastClock } from "./toast-clock";

test("a toast left alone ends after its time", () => {
  const clock = toastClock(1000);
  expect(clock.left(1000)).toBe(TOAST_MS);
  expect(clock.left(4000)).toBe(TOAST_MS - 3000);
});

test("a pause keeps the time left, and resuming goes on from there", () => {
  const clock = toastClock(0);
  clock.pause(5000);
  clock.resume(15000);
  expect(clock.left(15000)).toBe(1000);
  expect(clock.left(15500)).toBe(500);
});

test("pausing or resuming twice changes nothing", () => {
  const clock = toastClock(0);
  clock.pause(1000);
  clock.pause(3000);
  clock.resume(4000);
  clock.resume(5000);
  expect(clock.left(4000)).toBe(TOAST_MS - 1000);
});

test("however long it is paused, it ends at the cap", () => {
  const clock = toastClock(0);
  clock.pause(1000);
  expect(clock.left(1000)).toBe(TOAST_CAP_MS - 1000);
  expect(clock.left(TOAST_CAP_MS)).toBe(0);
  clock.resume(TOAST_CAP_MS - 2000);
  expect(clock.left(TOAST_CAP_MS - 2000)).toBe(2000);
});
