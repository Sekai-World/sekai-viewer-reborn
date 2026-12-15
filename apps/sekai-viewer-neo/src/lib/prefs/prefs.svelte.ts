import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { MediaQuery } from "svelte/reactivity";
import { effectOrigin, motionOn } from "#lib/motion/motion-on.js";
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
  #spreading = false;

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

  /**
   * Mirrors the settings onto <html>. A theme change spreads in a circle from where it was
   * made (a view transition); without view transitions it cross-fades; with reduced motion it
   * switches at once.
   */
  apply(root: HTMLElement): void {
    const dark = this.dark;
    if (root.classList.contains("dark") !== dark) this.#switchTheme(root, dark);
    root.dataset.motion = this.reducedMotion ? "reduce" : "full";
    if (this.current.accent === defaultPrefs.accent) delete root.dataset.accent;
    else root.dataset.accent = this.current.accent;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", dark ? "#1b5f55" : "#237f71");
  }

  #switchTheme(root: HTMLElement, dark: boolean): void {
    const toggle = (): void => {
      root.classList.toggle("dark", dark);
    };
    if (this.reducedMotion || !motionOn()) {
      toggle();
      return;
    }
    if (!document.startViewTransition || this.#spreading || root.dataset.navDir) {
      root.classList.add("theme-fading");
      toggle();
      window.setTimeout(() => root.classList.remove("theme-fading"), 240);
      return;
    }
    const { x, y } = effectOrigin(performance.now());
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty("--spread-x", `${x}px`);
    root.style.setProperty("--spread-y", `${y}px`);
    root.style.setProperty("--spread-r", `${radius}px`);
    root.dataset.themeSpread = "";
    this.#spreading = true;
    const transition = document.startViewTransition(toggle);
    void transition.finished.finally(() => {
      delete root.dataset.themeSpread;
      this.#spreading = false;
    });
  }
}

export const prefs = new PrefsState();
