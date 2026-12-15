import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { MediaQuery } from "svelte/reactivity";
import {
  defaultPrefs,
  readPrefs,
  resolveDark,
  resolveReducedMotion,
  savePref,
  type Prefs
} from "./prefs.js";

const systemDark = new MediaQuery("prefers-color-scheme: dark", false);
const systemReduce = new MediaQuery("prefers-reduced-motion: reduce", false);

/**
 * The visitor's settings as reactive state. `load()` reads them once in the browser; `set()`
 * saves one and applies it to <html> right away (see `apply`).
 */
class PrefsState {
  current = $state<Prefs>({ ...defaultPrefs });

  dark = $derived(resolveDark(this.current.themeMode, systemDark.current));
  reducedMotion = $derived(resolveReducedMotion(this.current.motion, systemReduce.current));

  load(): void {
    this.current = readPrefs();
  }

  set<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
    if (this.current[key] === value) return;
    this.current[key] = value;
    savePref(key, value, PUBLIC_SHARED_COOKIE_DOMAIN);
  }

  /** Mirrors the settings onto <html>; theme changes cross-fade unless motion is reduced. */
  apply(root: HTMLElement): void {
    const dark = this.dark;
    if (root.classList.contains("dark") !== dark) {
      root.classList.add("theme-fading");
      root.classList.toggle("dark", dark);
      window.setTimeout(() => root.classList.remove("theme-fading"), 240);
    }
    root.dataset.motion = this.reducedMotion ? "reduce" : "full";
    if (this.current.accent === defaultPrefs.accent) delete root.dataset.accent;
    else root.dataset.accent = this.current.accent;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#1b5f55" : "#237f71");
  }
}

export const prefs = new PrefsState();
