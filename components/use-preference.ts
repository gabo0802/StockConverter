"use client";

import { useSyncExternalStore } from "react";
import type { Locale } from "@/lib/swing/copy";
import { THEME_KEY, type ThemeMode } from "@/lib/theme";

const LOCALE_KEY = "strategy-signal-language";

const listeners = new Set<() => void>();
/** Holds the choice for this visit when the browser blocks storage. */
const chosen = new Map<string, string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key) ?? chosen.get(key) ?? null;
  } catch {
    return chosen.get(key) ?? null;
  }
}

function write(key: string, value: string) {
  chosen.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private windows can block storage. The choice then lasts for this visit.
  }
  listeners.forEach((listener) => listener());
}

function readTheme(): ThemeMode {
  const stored = read(THEME_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function readLocale(): Locale {
  const stored = read(LOCALE_KEY);
  if (stored === "en" || stored === "es") {
    return stored;
  }
  return navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
}

export function useTheme(): [ThemeMode, (theme: ThemeMode) => void] {
  const theme = useSyncExternalStore<ThemeMode>(subscribe, readTheme, () => "light");
  return [theme, (next) => write(THEME_KEY, next)];
}

export function useLocale(): [Locale, (locale: Locale) => void] {
  const locale = useSyncExternalStore<Locale>(subscribe, readLocale, () => "en");
  return [locale, (next) => write(LOCALE_KEY, next)];
}
