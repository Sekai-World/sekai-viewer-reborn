import { SvelteSet } from "svelte/reactivity";
import {
  runningLevel,
  savedEntitlements,
  type Entitlements,
  type LinkProvider,
  type SupporterLevel,
  type SupporterLinks,
  type SupporterTicket
} from "@platform/sekai-domain/account/entitlements";
import { claimsOf } from "@platform/sekai-domain/account/oidc";
import {
  SupporterError,
  type CodeSite,
  type SupporterApi
} from "@platform/sekai-domain/account/supporter-api";

const FRESH_MS = 5 * 60_000;

type SignedIn = { readonly sub: string; readonly token: () => Promise<string | null> };

export type SupporterStateOptions = {
  readonly api: SupporterApi;
  readonly entitlementsKey: string;
  readonly linkFromKey: string;
  readonly readStorage: (key: string) => string | null;
  readonly writeStorage: (key: string, value: string | null) => void;
  readonly readSessionStorage: (key: string) => string | null;
  readonly writeSessionStorage: (key: string, value: string) => void;
  readonly removeSessionStorage: (key: string) => void;
  readonly locale: () => string;
  readonly patreonRedirectUri: () => string;
  readonly prepareReturnPath: (path: string) => string;
  readonly restoreReturnPath: (path: string | null) => string;
  readonly markAdFree: (
    entitlements: Entitlements | null,
    saved: string | null,
    now: number
  ) => void;
  readonly now?: () => number;
  /** Classic waits for a successful entitlement read before allowing ads. */
  readonly pendingGuard?: boolean;
};

export class SupporterState {
  entitlements = $state.raw<Entitlements | null>(null);
  /** Classic account gating uses these while an entitlement read is pending or has failed. */
  entitlementsResolved = $state(false);
  entitlementsFailed = $state(false);
  links = $state.raw<SupporterLinks | null>(null);
  /** The links could not be read. */
  linksFailed = $state(false);
  /** The unused tickets of the linked accounts, soonest to end first. */
  tickets = $state.raw<readonly SupporterTicket[] | null>(null);
  ticketsFailed = $state(false);
  /** Why the last visit to Patreon did not link it (an error code, "" without one). */
  patreonProblem = $state<string | null>(null);
  #who: SignedIn | null = null;
  #readAt = -Infinity;
  /** Reads count from when they were asked for, changes from their answer: a late older one is
   *  dropped, and a read asked for during a change never undoes it. */
  #asked = 0;
  #taken = 0;
  /** Goes up whenever a link was made or ended here. */
  #marks = 0;
  /** Goes up whenever the tickets are asked for: only the last answer counts. */
  #ticketTurn = 0;
  /** Goes up whenever the tickets change here. */
  #ticketMarks = 0;
  /** How many changes of the entitlements were answered. */
  #changes = 0;
  readonly #entitlementListeners = new SvelteSet<() => void>();
  #refreshing: { who: SignedIn; pending: Promise<void> } | null = null;
  readonly #options: SupporterStateOptions;

  constructor(options: SupporterStateOptions) {
    this.#options = options;
  }

  #now(): number {
    return this.#options.now?.() ?? Date.now();
  }

  #guarded(): boolean {
    return this.#options.pendingGuard === true;
  }

  subscribeEntitlements(listener: () => void): () => void {
    this.#entitlementListeners.add(listener);
    return () => this.#entitlementListeners.delete(listener);
  }

  #notifyEntitlements(): void {
    for (const listener of this.#entitlementListeners) listener();
  }

  /** The level still running, or null. */
  get level(): SupporterLevel | null {
    return runningLevel(this.entitlements, this.#now());
  }

  /** Follows a sign-in: shows what this device saved for it, then asks sekai-api. */
  follow(who: SignedIn): void {
    this.#reset(who);
    let saved: string | null = null;
    try {
      saved = this.#options.readStorage(this.#options.entitlementsKey);
    } catch {
      // Storage blocked: sekai-api's answer it is.
    }
    this.#show(savedEntitlements(saved, who.sub));
    void this.refresh();
  }

  /** Nobody is signed in here any more. */
  leave(): void {
    this.#reset(null);
    this.#show(null);
  }

  #reset(who: SignedIn | null): void {
    this.#who = who;
    this.#readAt = -Infinity;
    if (this.#guarded()) {
      this.entitlementsResolved = false;
      this.entitlementsFailed = false;
    }
    this.links = null;
    this.linksFailed = false;
    this.#ticketTurn += 1;
    this.tickets = null;
    this.ticketsFailed = false;
    this.patreonProblem = null;
    if (this.#guarded()) this.#notifyEntitlements();
  }

  #show(entitlements: Entitlements | null): void {
    this.entitlements = entitlements;
    const saved =
      this.#who && entitlements ? JSON.stringify({ sub: this.#who.sub, ...entitlements }) : null;
    try {
      this.#options.writeStorage(this.#options.entitlementsKey, saved);
    } catch {
      // Storage blocked or full: the support state still lasts this page.
    }
    this.#options.markAdFree(entitlements, saved, this.#now());
    if (this.#guarded()) this.#notifyEntitlements();
  }

  /** Runs `ask` with a token; its answer counts only while the same sign-in is followed. */
  async as<T>(ask: (token: string) => Promise<T>): Promise<T> {
    const who = this.#who;
    const token = await who?.token().catch(() => null);
    // Another tab may have signed in as someone else since: never act for them here.
    const sub = token ? claimsOf(token)?.sub : undefined;
    if (!who || !token || (sub !== undefined && sub !== who.sub)) throw new SupporterError(null);
    const answer = await ask(token);
    if (this.#who !== who) throw new SupporterError(null);
    return answer;
  }

  async #take(
    kind: "read" | "change",
    ask: (token: string) => Promise<Entitlements>,
    failClosed = kind === "change"
  ): Promise<void> {
    const who = this.#who;
    const asked = ++this.#asked;
    const changes = this.#changes;
    if (this.#guarded()) {
      if (failClosed || !this.entitlementsResolved) this.entitlementsResolved = false;
      this.entitlementsFailed = false;
      this.#notifyEntitlements();
    }
    try {
      const entitlements = await this.as(ask);
      if (kind === "change") {
        // Another change was answered meanwhile, so either answer can be the older one.
        if (changes !== this.#changes) queueMicrotask(() => void this.#readAgain());
        this.#changes += 1;
      }
      const turn = kind === "change" ? ++this.#asked : asked;
      if (turn < this.#taken) return;
      this.#taken = turn;
      this.#readAt = this.#now();
      this.#show(entitlements);
      if (this.#guarded()) {
        this.entitlementsResolved = true;
        this.entitlementsFailed = false;
        this.#notifyEntitlements();
      }
    } catch (error) {
      if (this.#guarded() && this.#who === who && asked >= this.#taken) {
        this.entitlementsResolved = false;
        this.entitlementsFailed = true;
        this.#notifyEntitlements();
      }
      throw error;
    }
  }

  /** Reads the entitlements again unless they were just read; a failure keeps the last ones. */
  async refresh(force = false, failClosed = false): Promise<void> {
    const who = this.#who;
    if (!who) return;
    if (!this.#guarded()) {
      if (this.#now() - this.#readAt < FRESH_MS) return;
      await this.#take("read", (token) => this.#options.api.entitlements(token)).catch(() => {});
      return;
    }
    if (this.#refreshing?.who === who) {
      await this.#refreshing.pending;
      if (!force || this.#who !== who) return;
    }
    if (!force && !this.entitlementsFailed && this.#now() - this.#readAt < FRESH_MS) return;
    const until = this.entitlements?.adFree.until;
    const expiresAt = until ? Date.parse(until) : Number.NaN;
    const expiredAdFree = Number.isFinite(expiresAt) && expiresAt <= this.#now();
    const pending = this.#take(
      "read",
      (token) => this.#options.api.entitlements(token),
      failClosed || expiredAdFree
    ).catch(() => {});
    const refresh = { who, pending };
    this.#refreshing = refresh;
    try {
      await pending;
    } finally {
      if (this.#refreshing === refresh) this.#refreshing = null;
    }
  }

  /** Reads the entitlements again though they were just read: something changed them. */
  #readAgain(): Promise<void> {
    this.#readAt = -Infinity;
    return this.refresh(this.#guarded(), this.#guarded());
  }

  /** Reads which supporter accounts are linked. */
  async loadLinks(): Promise<void> {
    this.linksFailed = false;
    const who = this.#who;
    const marks = this.#marks;
    try {
      const links = await this.as((token) => this.#options.api.links(token));
      // Asked for before a link or the hiding changed here: ask again.
      if (marks !== this.#marks) return await this.loadLinks();
      this.links = links;
    } catch {
      if (this.#who === who) this.linksFailed = true;
    }
  }

  #mark(provider: LinkProvider, linked: boolean): void {
    this.#marks += 1;
    // The tickets are those of the linked accounts.
    this.#ticketMarks += 1;
    if (this.tickets) void this.loadTickets();
    if (!this.links) return;
    const others = this.links.linked.filter((each) => each !== provider);
    const now = linked ? [...others, provider] : others;
    this.links = { ...this.links, linked: now, hidden: now.length > 0 && this.links.hidden };
  }

  /** Reads the visitor's unused tickets. */
  async loadTickets(): Promise<void> {
    this.ticketsFailed = false;
    const turn = ++this.#ticketTurn;
    const marks = this.#ticketMarks;
    try {
      const tickets = await this.as((token) => this.#options.api.tickets(token));
      if (turn !== this.#ticketTurn) return;
      // Asked for before they changed here: ask again.
      if (marks !== this.#ticketMarks) return await this.loadTickets();
      this.tickets = tickets;
    } catch {
      if (turn === this.#ticketTurn) this.ticketsFailed = true;
    }
  }

  #changeTickets(change: (tickets: readonly SupporterTicket[]) => SupporterTicket[]): void {
    this.#ticketMarks += 1;
    if (this.tickets) this.tickets = change(this.tickets);
  }

  /**
   * Uses a ticket one way or another. When it fails without a reason, or because there is no such
   * ticket (any more), it may have been used here with the answer lost: what the visitor has now
   * is read again.
   */
  async #useUp(ask: (token: string) => Promise<Entitlements>): Promise<void> {
    try {
      await this.#take("change", ask);
    } catch (error) {
      const problem = problemOf(error);
      if (problem === "") void this.loadTickets();
      if (["", "UNKNOWN_TICKET", "INVALID_TICKET_CODE"].includes(problem)) void this.#readAgain();
      throw error;
    }
  }

  /** Uses a ticket for the visitor. */
  async useTicket(id: string): Promise<void> {
    await this.#useUp((token) => this.#options.api.useTicket(token, id));
    this.#changeTickets((tickets) => tickets.filter((each) => each.id !== id));
  }

  /** Takes a ticket out as a code to give away. */
  async ticketCode(id: string): Promise<string> {
    const code = await this.as((token) => this.#options.api.ticketCode(token, id));
    this.#changeTickets((tickets) =>
      tickets.map((each) => (each.id === id ? { ...each, hasCode: true } : each))
    );
    return code;
  }

  /** Uses the ticket a code stands for, which can be one of the visitor's own. */
  async redeem(code: string): Promise<void> {
    await this.#useUp((token) => this.#options.api.redeem(token, code));
    void this.loadTickets();
  }

  /** Off to Patreon; it comes back to the configured path, then to `from` (path and query). */
  async startPatreon(from: string): Promise<void> {
    this.patreonProblem = null;
    const url = await this.as((token) =>
      this.#options.api.startPatreon(token, this.#options.patreonRedirectUri())
    );
    try {
      this.#options.writeSessionStorage(
        this.#options.linkFromKey,
        this.#options.prepareReturnPath(from)
      );
    } catch {
      // Storage blocked: the visitor comes back to the configured fallback page.
    }
    window.location.assign(url);
  }

  async #finishPatreonAnswer(code: string, state: string): Promise<void> {
    try {
      await this.#take("change", (token) =>
        this.#options.api.finishPatreon(token, {
          code,
          state,
          redirectUri: this.#options.patreonRedirectUri()
        })
      );
      this.#mark("patreon", true);
    } catch (error) {
      await this.#handlePatreonFailure(error);
    }
  }

  async #handlePatreonFailure(error: unknown): Promise<void> {
    const problem = problemOf(error);
    if (problem === "LINK_REFUSED" && (await this.#patreonIsLinked())) {
      await this.#readAgain();
      return;
    }
    this.patreonProblem = problem;
  }

  async #patreonIsLinked(): Promise<boolean> {
    await this.loadLinks();
    return this.links?.linked.includes("patreon") === true;
  }

  #returnFromPatreon(): string {
    let path: string | null;
    try {
      path = this.#options.readSessionStorage(this.#options.linkFromKey);
      this.#options.removeSessionStorage(this.#options.linkFromKey);
    } catch {
      // Storage blocked: use the configured fallback page.
      path = null;
    }
    return this.#options.restoreReturnPath(path);
  }

  /**
   * Finishes a visit to Patreon from the query it came back with, and answers the page the
   * visitor left. What went wrong is in `patreonProblem`; saying no there is not a problem.
   */
  async finishPatreon(query: URLSearchParams): Promise<string> {
    const code = query.get("code");
    const state = query.get("state");
    if (code && state) await this.#finishPatreonAnswer(code, state);
    else if (query.get("error") !== "access_denied") this.patreonProblem = "";
    return this.#returnFromPatreon();
  }

  /** Has a code sent to the supporter `input` names (Ko-fi: email, 爱发电: order number). */
  sendCode(provider: CodeSite, input: string): Promise<void> {
    return this.as((token) =>
      this.#options.api.sendCode(token, provider, input, this.#options.locale())
    );
  }

  /** Links the account the code was sent to. */
  async finishCode(provider: CodeSite, code: string): Promise<void> {
    await this.#take("change", (token) => this.#options.api.finishCode(token, provider, code));
    this.#mark(provider, true);
    // Whether that account is off the public supporters came with it.
    void this.loadLinks();
  }

  /** Takes the visitor off the public supporters, or puts them back. */
  async setHidden(hidden: boolean): Promise<void> {
    try {
      const now = await this.as((token) => this.#options.api.setHidden(token, hidden));
      this.#marks += 1;
      if (this.links) this.links = { ...this.links, hidden: now };
    } catch (error) {
      if (problemOf(error) !== "") throw error;
      // It may have been done with the answer lost; asking again would then undo it.
      this.#marks += 1;
      await this.loadLinks();
      if (this.linksFailed || this.links?.hidden !== hidden) throw error;
    }
  }

  async unlink(provider: LinkProvider): Promise<void> {
    await this.as((token) => this.#options.api.unlink(token, provider));
    this.#mark(provider, false);
    await this.#readAgain();
  }
}

/** A failure's sekai-api code, "" without one. */
export const problemOf = (error: unknown): string =>
  (error instanceof SupporterError ? error.code : null) ?? "";

const problemKeys: Readonly<Record<string, string>> = {
  INVALID_EMAIL: "support.link.problem.email",
  INVALID_ORDER_NUMBER: "support.link.problem.order",
  INVALID_LINK_CODE: "support.link.problem.code",
  TOO_MANY_CODES: "support.link.problem.tooMany",
  INVALID_TICKET_CODE: "support.link.problem.code",
  TOO_MANY_TRIES: "support.link.problem.tooMany",
  UNKNOWN_TICKET: "support.ticket.problem.gone",
  POLL_CLOSED: "vote.problem.closed",
  UNKNOWN_POLL: "vote.problem.closed",
  NOT_ENOUGH_VOTES: "vote.problem.notEnough",
  INVALID_POLL: "admin.poll.problem.invalid",
  HAS_VOTES: "admin.poll.problem.hasVotes",
  TOO_LATE_TO_REOPEN: "admin.poll.problem.tooLate"
};

/** The text that says what went wrong, `other` when sekai-api did not say. */
export const problemKey = (code: string, other = "support.link.problem.other"): string =>
  problemKeys[code] ?? other;
