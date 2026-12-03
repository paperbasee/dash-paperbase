/**
 * Signing in at Accounts (lib/accounts/sign-in): the trip out to `/authorize` with PKCE, and the
 * way back -- the code traded at `/token` for the pass, by this tab only, once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  TRIP_KEY,
  authorizeUrl,
  challengeFor,
  finishSignIn,
  idTokenFits,
  supportVisitUrl,
} from "@/lib/accounts/sign-in";

import { ACCOUNTS, DASHBOARD, aPass, aTab, answer, jwt } from "./browser";

beforeEach(() => {
  aTab();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** The trip kept for its return, by its `state`. */
const kept = (out: URL) => JSON.parse(localStorage.getItem(`${TRIP_KEY}${out.searchParams.get("state")}`)!);

/** Out to Accounts and back: the query Accounts returns with, for the trip just started. */
async function aTrip(extra = {}) {
  const out = new URL(await authorizeUrl(extra));
  return { out, back: new URLSearchParams({ code: "the-code", state: out.searchParams.get("state")! }) };
}

function accountsGives(body: unknown, status = 200) {
  const fetch = vi.fn(async () => answer(status, body));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const idToken = (nonce: string, claims = {}) => jwt({ iss: ACCOUNTS, aud: "paperbase-dashboard", nonce, ...claims });

describe("the trip out", () => {
  it("is PKCE's S256, as RFC 7636 computes it", async () => {
    expect(await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("asks Accounts for a code for the dashboard, back to its registered address", async () => {
    const { out } = await aTrip();
    expect(`${out.origin}${out.pathname}`).toBe(`${ACCOUNTS}/authorize`);
    const query = Object.fromEntries(out.searchParams);
    expect(query).toMatchObject({
      client_id: "paperbase-dashboard",
      response_type: "code",
      redirect_uri: `${DASHBOARD}/auth/callback`,
      scope: "openid profile email phone",
      code_challenge_method: "S256",
    });
    // The verifier stays in this browser; only its challenge travels.
    const trip = kept(out);
    expect(query.code_challenge).toBe(await challengeFor(trip.verifier));
    expect(query.nonce).toBe(trip.nonce);
    expect(query).not.toHaveProperty("prompt");
  });

  it("carries sign-up, why the last sign-in ended and the dashboard's language", async () => {
    const { out } = await aTrip({ prompt: "create", ended: "access_changed", locale: "bn" });
    expect(out.searchParams.get("prompt")).toBe("create");
    expect(out.searchParams.get("ended")).toBe("access_changed");
    expect(out.searchParams.get("ui_locales")).toBe("bn");
  });

  it("starts a support visit at Accounts with the ticket, then goes on to the same trip", async () => {
    const start = new URL(await supportVisitUrl("tkt_1", "en"));
    expect(`${start.origin}${start.pathname}`).toBe(`${ACCOUNTS}/support/start`);
    expect(start.searchParams.get("ticket")).toBe("tkt_1");
    const next = start.searchParams.get("next")!;
    expect(next.startsWith("/authorize?")).toBe(true);
    expect(kept(new URL(next, ACCOUNTS))).toBeTruthy();
  });

  it("tells Accounts of a person joining a shop's team, and never the invite's token", async () => {
    const { out } = await aTrip({ prompt: "create", next: "/team/invite?token=raw-token" });
    expect(out.searchParams.get("joining")).toBe("team");
    expect(out.toString()).not.toContain("raw-token");
    expect((await aTrip({ next: "/orders" })).out.searchParams.has("joining")).toBe(false);
  });

  it("tells Accounts the invited address, for its pages to fill in", async () => {
    const { out } = await aTrip({ prompt: "create", next: "/team/invite?token=t", email: "rahim@example.test" });
    expect(out.searchParams.get("login_hint")).toBe("rahim@example.test");
    expect((await aTrip()).out.searchParams.has("login_hint")).toBe(false);
  });

  it("forgets the trips nobody came back from", async () => {
    const { out: old } = await aTrip();
    vi.useFakeTimers({ now: Date.now() + 31 * 60 * 1000, toFake: ["Date"] });
    const { out: young } = await aTrip();
    vi.useRealTimers();
    expect(kept(old)).toBeNull();
    expect(kept(young)).toBeTruthy();
  });
});

describe("the way back", () => {
  it("trades the code, with the verifier, for the pass", async () => {
    const { out, back } = await aTrip({ next: "/orders" });
    const { verifier, nonce } = kept(out);
    const pass = aPass();
    const fetch = accountsGives({ access_token: pass, id_token: idToken(nonce) });
    expect(await finishSignIn(back)).toEqual({ ok: true, pass, next: "/orders" });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ACCOUNTS}/token`);
    const form = new URLSearchParams(init.body as URLSearchParams);
    expect(Object.fromEntries(form)).toEqual({
      grant_type: "authorization_code",
      code: "the-code",
      redirect_uri: `${DASHBOARD}/auth/callback`,
      client_id: "paperbase-dashboard",
      code_verifier: verifier,
    });
  });

  it("is each trip's own, whichever tab comes back first", async () => {
    // "Check your email" waits in one tab; the email's link opens another (owner, 2026-12-04).
    const invited = await aTrip({ next: "/team/invite?token=t" });
    const other = await aTrip({ next: "/orders" });
    for (const [trip, next] of [[invited, "/team/invite?token=t"], [other, "/orders"]] as const) {
      accountsGives({ access_token: aPass(), id_token: idToken(kept(trip.out).nonce) });
      expect(await finishSignIn(trip.back)).toMatchObject({ ok: true, next });
    }
  });

  it("is this browser's trip only, and once", async () => {
    const { out, back } = await aTrip();
    const { nonce } = kept(out);
    accountsGives({ access_token: aPass(), id_token: idToken(nonce) });
    expect((await finishSignIn(back)).ok).toBe(true);
    expect(await finishSignIn(back)).toEqual({ ok: false, failure: "lost" });
  });

  it("refuses a state that is not this trip's", async () => {
    const { back } = await aTrip();
    back.set("state", "someone-elses");
    const fetch = accountsGives({});
    expect(await finishSignIn(back)).toEqual({ ok: false, failure: "lost" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says Accounts' refusal as such", async () => {
    const { back } = await aTrip();
    back.delete("code");
    back.set("error", "access_denied");
    expect(await finishSignIn(back)).toEqual({ ok: false, failure: "refused" });

    const second = await aTrip();
    accountsGives({ error: "invalid_grant" }, 400);
    expect(await finishSignIn(second.back)).toEqual({ ok: false, failure: "refused" });
  });

  it("refuses an ID token from another trip", async () => {
    const { back } = await aTrip();
    accountsGives({ access_token: aPass(), id_token: idToken("another-nonce") });
    expect(await finishSignIn(back)).toEqual({ ok: false, failure: "refused" });
  });

  it("tells Accounts away from a refusal", async () => {
    const { back } = await aTrip();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await finishSignIn(back)).toEqual({ ok: false, failure: "unreachable" });

    const second = await aTrip();
    accountsGives({}, 502);
    expect(await finishSignIn(second.back)).toEqual({ ok: false, failure: "unreachable" });
  });
});

describe("the ID token", () => {
  it("must be Accounts', for the dashboard, with the trip's nonce", () => {
    expect(idTokenFits(idToken("n"), "n")).toBe(true);
    expect(idTokenFits(idToken("n", { aud: ["paperbase-dashboard", "other"] }), "n")).toBe(true);
    expect(idTokenFits(idToken("n", { iss: "https://evil.example" }), "n")).toBe(false);
    expect(idTokenFits(idToken("n", { aud: "another-client" }), "n")).toBe(false);
    expect(idTokenFits("rubbish", "n")).toBe(false);
    expect(idTokenFits(undefined, "n")).toBe(false);
  });
});
