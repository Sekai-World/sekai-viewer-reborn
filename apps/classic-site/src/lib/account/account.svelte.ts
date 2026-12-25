import { browser } from "$app/env";
import { PUBLIC_OIDC_CLIENT_ID, PUBLIC_OIDC_ISSUER_URL } from "$app/env/public";
import { repoLocaleByUiLocale } from "@platform/i18n-runtime";
import { adsAllowedFor, type Entitlements } from "./entitlements.js";
import { getActivatedClassicLocale } from "#classic/i18n/runtime.js";
import { toRebornLocale } from "#classic/i18n/locales.js";
import { resolveVisitorClassicLocale } from "#classic/i18n/visitor.js";
import { base, withBase } from "#classic/paths.js";
import { ENTITLEMENTS_STORAGE_KEY, supporter } from "./supporter.svelte.js";
import { oidcConfig, passkeysUrl, returnUri, type Profile } from "./oidc.js";
import { Session, type SessionStorageKeys } from "@platform/sekai-domain/account/session";

export const CLASSIC_AUTH_STORAGE_KEY = "classic_auth";
export const CLASSIC_PENDING_STORAGE_KEY = "classic_auth_pending";
export const CLASSIC_ANSWER_STORAGE_KEY = "classic_auth_answer";

const SESSION_KEYS: SessionStorageKeys = {
  auth: CLASSIC_AUTH_STORAGE_KEY,
  pending: CLASSIC_PENDING_STORAGE_KEY,
  answer: CLASSIC_ANSWER_STORAGE_KEY
};

const storage = (kind: "localStorage" | "sessionStorage"): Storage | null => {
  try {
    return window[kind];
  } catch {
    return null;
  }
};

const MAX_TIMEOUT_MS = 2_147_483_647;

class ClassicAccountState {
  readonly config = oidcConfig(PUBLIC_OIDC_ISSUER_URL, PUBLIC_OIDC_CLIENT_ID);
  /** Who is signed in; null when nobody is. */
  profile = $state<Profile | null>(null);
  /** Whether the last sign-in attempt returned without a usable session. */
  signInFailed = $state(false);
  /** Ads stay off until browser startup and a signed-in entitlement read have resolved. */
  adsAllowed = $state(false);
  #session: Session | null = null;
  #started: Promise<void> | null = null;
  #initialized = false;
  #followed: string | null = null;
  #stopEntitlements: (() => void) | null = null;
  #expiryTimer: ReturnType<typeof setTimeout> | null = null;

  get enabled(): boolean {
    return this.config !== null;
  }

  #sessionOf(): Session | null {
    if (!this.config) return null;
    this.#session ??= new Session({
      config: this.config,
      keys: SESSION_KEYS,
      local: storage("localStorage"),
      session: storage("sessionStorage"),
      fetch: (...args) => globalThis.fetch(...args),
      now: () => Date.now(),
      go: (url) => window.location.assign(url)
    });
    return this.#session;
  }

  start(): Promise<void> {
    this.#started ??= this.#start();
    return this.#started;
  }

  async #start(): Promise<void> {
    if (!browser) return;
    this.#stopEntitlements?.();
    this.#stopEntitlements = supporter.subscribeEntitlements(() => this.#updateAdsAllowed());
    try {
      const session = this.#sessionOf();
      if (session) {
        try {
          const result = await session.completeSignIn();
          this.signInFailed = result === "failed";
        } catch {
          this.signInFailed = true;
        }
        this.#refresh();
        window.addEventListener("storage", this.#onStorage);
        document.addEventListener("visibilitychange", this.#onVisibility);
      } else {
        this.#followed = null;
        supporter.leave();
      }
    } finally {
      this.#initialized = true;
      this.#updateAdsAllowed();
    }
  }

  #onStorage = (event: StorageEvent): void => {
    if (event.key === ENTITLEMENTS_STORAGE_KEY) {
      void supporter.refresh(true, true);
      return;
    }
    if (event.key === CLASSIC_AUTH_STORAGE_KEY || event.key === null) this.#refresh();
  };

  #onVisibility = (): void => {
    if (document.visibilityState === "visible") this.#refresh();
  };

  #refresh(): void {
    const session = this.#session;
    const profile = session?.profile() ?? null;
    const signInId = profile ? (session?.signInId() ?? null) : null;
    const followed = profile && signInId ? `${profile.sub}:${signInId}` : null;
    this.profile = profile;
    if (followed !== this.#followed) {
      this.#followed = followed;
      if (profile && session) {
        supporter.follow({
          sub: profile.sub,
          token: async () => {
            const token = await session.accessToken();
            if (!token) this.#refresh();
            return token;
          }
        });
      } else {
        supporter.leave();
      }
    } else if (profile) {
      void supporter.refresh();
    }
    this.#updateAdsAllowed();
  }

  #updateAdsAllowed(): void {
    const now = Date.now();
    const entitlements: Entitlements | null = supporter.entitlements;
    const until = entitlements?.adFree.until;
    const adFreeUntil = until ? Date.parse(until) : Number.NaN;
    const adFree = Number.isFinite(adFreeUntil) && adFreeUntil > now;
    if (browser) document.documentElement.toggleAttribute("data-ad-free", adFree);
    this.adsAllowed = adsAllowedFor({
      initialized: this.#initialized,
      signedIn: this.profile !== null,
      entitlementsResolved: supporter.entitlementsResolved,
      entitlements,
      now
    });
    this.#scheduleExpiry(adFreeUntil, now);
  }

  #scheduleExpiry(until: number, now: number): void {
    if (this.#expiryTimer !== null) clearTimeout(this.#expiryTimer);
    this.#expiryTimer = null;
    if (!Number.isFinite(until) || until <= now) return;
    this.#expiryTimer = setTimeout(
      () => this.#updateAdsAllowed(),
      Math.min(until - now + 1, MAX_TIMEOUT_MS)
    );
  }

  #returnHref(path?: string): string {
    const current = window.location.href;
    if (!path) return current;
    try {
      const target = new URL(path, window.location.origin);
      if (target.origin !== window.location.origin) return current;
      const insideBase =
        !base || target.pathname === base || target.pathname.startsWith(`${base}/`);
      const pathname = insideBase ? target.pathname : withBase(target.pathname);
      return new URL(`${pathname}${target.search}${target.hash}`, target.origin).href;
    } catch {
      return current;
    }
  }

  signIn = (path?: string): void => {
    const session = this.#sessionOf();
    if (!session) return;
    this.signInFailed = false;
    const locale = toRebornLocale(getActivatedClassicLocale() ?? resolveVisitorClassicLocale());
    void session.signIn(this.#returnHref(path), repoLocaleByUiLocale[locale]);
  };

  openPasskeys = (): void => {
    if (!this.config) return;
    window.location.assign(passkeysUrl(this.config, returnUri(window.location.href)));
  };

  signOut = (): void => {
    if (!this.#session) return;
    this.#session.signOut(window.location.href);
    this.#refresh();
  };

  forget = (): void => {
    if (!this.#session) return;
    this.#session.forget();
    this.#refresh();
  };
}

export const account = new ClassicAccountState();
