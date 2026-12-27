"use client";

import { useSyncExternalStore } from "react";

/** Where installing stands on this device: already installed, the browser's dialog can be opened, or only the written steps help. */
export type InstallState = "installed" | "prompt" | "manual";

/** The browser's install event, kept by installScript (install-script.ts) before the page loads. */
type Kept = Event & { prompt: () => Promise<unknown> };
type InstallWindow = Window & { __installPrompt?: Kept | null; navigator: Navigator & { standalone?: boolean } };

export function installState(win: InstallWindow): InstallState {
  if (win.matchMedia("(display-mode: standalone)").matches || win.navigator.standalone) return "installed";
  return win.__installPrompt ? "prompt" : "manual";
}

function subscribe(onChange: () => void) {
  window.addEventListener("installchange", onChange);
  return () => window.removeEventListener("installchange", onChange);
}

/** Null on the server and the first paint, before the browser has been asked: show nothing install-related yet. */
export function useInstall(): InstallState | null {
  return useSyncExternalStore(subscribe, () => installState(window as InstallWindow), () => null);
}

/** Opens the browser's install dialog. Each kept event works once, so it is let go. */
export function install(win: InstallWindow = window as InstallWindow) {
  const kept = win.__installPrompt;
  if (!kept) return;
  win.__installPrompt = null;
  win.dispatchEvent(new Event("installchange"));
  void kept.prompt();
}
