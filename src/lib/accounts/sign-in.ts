/**
 * Signing in at Accounts, the standard's way (OpenID Connect's authorization code with PKCE,
 * guidelines/accounts-plan.md, section 7): the dashboard sends the browser to Accounts'
 * `/authorize`, Accounts signs the person in (or sees they already are) and sends them back to
 * `/auth/callback` with a one-time code, and this page trades the code at `/token` for the entry
 * pass. Only this browser can trade it: it alone holds the PKCE verifier, kept for the trip where
 * every tab can read it, since the sign-in email's link finishes the trip in a new tab.
 *
 * Sign-up is the same trip with `prompt=create`; a support visit starts it at Accounts'
 * `/support/start` with the admin's ticket.
 */

import { CLIENT_ID, SCOPES, accountsUrl, callbackUrl } from "./config";

/** Each trip in progress is kept under this and its own `state`. */
export const TRIP_KEY = "paperbase_sign_in:";
/** A trip older than this is not finished: the code would have run out anyway. */
const TRIP_MAX_AGE_MS = 30 * 60 * 1000;

interface Trip {
  verifier: string;
  nonce: string;
  /** Where in the dashboard to go after: a safe, locale-free path, or "". */
  next: string;
  startedAt: number;
}

export interface SignInRequest {
  /** Where to go after signing in (already checked by getSafeNextPath). */
  next?: string | null;
  /** Why the last sign-in ended, for Accounts' sign-in page to say (lib/sign-in-ended). */
  ended?: string | null;
  /** `create`: Accounts' sign-up instead of its sign-in. */
  prompt?: "create";
  /** The address a team invite was sent to: Accounts' pages fill it in and lock it. */
  email?: string | null;
  /** The dashboard's language, for Accounts' pages. */
  locale?: string;
}

function base64Url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** A random value for state, nonce and the verifier: 32 bytes, base64url. */
export function randomValue(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/** PKCE's S256 challenge for a verifier (RFC 7636). */
export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

function readTrip(key: string): Trip | null {
  try {
    const trip = JSON.parse(localStorage.getItem(key) ?? "null") as Trip | null;
    return trip && Date.now() - trip.startedAt <= TRIP_MAX_AGE_MS ? trip : null;
  } catch {
    return null;
  }
}

/** The trips nobody came back from. */
function forgetOldTrips(): void {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
  for (const key of keys) if (key?.startsWith(TRIP_KEY) && !readTrip(key)) localStorage.removeItem(key);
}

/** Accounts' `joining`, for someone on their way to a team invite: its pages then speak of the team, not of opening a shop. */
const joinsATeam = (next: string | null | undefined) => Boolean(next?.startsWith("/team/invite"));

/**
 * The address of Accounts' `/authorize` for this trip, with the trip kept for its return. Extra
 * parameters Accounts' pages read from it: `ended` (why the last sign-in ended), `joining`, the
 * standard's `login_hint` and `ui_locales`. Where the person is going (`next`) stays in this browser: a team invite's token is
 * in it.
 */
export async function authorizeUrl(request: SignInRequest = {}): Promise<string> {
  forgetOldTrips();
  const state = randomValue();
  const trip: Trip = {
    verifier: randomValue(),
    nonce: randomValue(),
    next: request.next ?? "",
    startedAt: Date.now(),
  };
  localStorage.setItem(`${TRIP_KEY}${state}`, JSON.stringify(trip));
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: "code",
    redirect_uri: callbackUrl(),
    scope: SCOPES,
    state,
    nonce: trip.nonce,
    code_challenge: await challengeFor(trip.verifier),
    code_challenge_method: "S256",
  });
  if (request.prompt) params.set("prompt", request.prompt);
  if (request.ended) params.set("ended", request.ended);
  if (joinsATeam(request.next)) params.set("joining", "team");
  if (request.email) params.set("login_hint", request.email);
  if (request.locale) params.set("ui_locales", request.locale);
  return `${accountsUrl()}/authorize?${params.toString()}`;
}

/**
 * Where a support visit starts: Accounts spends the admin's ticket, starts the support sign-in,
 * then goes on to the same `/authorize` trip (accounts-paperbase signin/views.support_start).
 */
export async function supportVisitUrl(ticket: string, locale?: string): Promise<string> {
  const authorize = new URL(await authorizeUrl({ locale }));
  const params = new URLSearchParams({ ticket, next: `${authorize.pathname}${authorize.search}` });
  return `${accountsUrl()}/support/start?${params.toString()}`;
}

/** Why a return from Accounts did not sign anyone in. */
export type SignInFailure =
  /** No trip of this browser's, or a stale one: start again. */
  | "lost"
  /** Accounts said no (a code used or run out, `login_required`, ...): start again. */
  | "refused"
  /** Accounts could not be reached. */
  | "unreachable";

export type SignInResult = { ok: true; pass: string; next: string } | { ok: false; failure: SignInFailure };

/** The trip Accounts returned from, once. */
function takeTrip(state: string | null): Trip | null {
  const key = `${TRIP_KEY}${state}`;
  const trip = readTrip(key);
  localStorage.removeItem(key);
  return trip;
}

/** The ID token's claims, read (not checked): it came straight from Accounts over TLS. */
function idTokenClaims(idToken: unknown): Record<string, unknown> | null {
  if (typeof idToken !== "string") return null;
  try {
    const part = idToken.split(".")[1] ?? "";
    const padded = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * The ID token is for this trip: Accounts', for the dashboard, with this trip's nonce. Its
 * signature is not checked: it came straight from Accounts' `/token` over TLS (OpenID Connect
 * Core 3.1.3.7), and the API checks the pass's stamp itself.
 */
export function idTokenFits(idToken: unknown, nonce: string, issuer: string = accountsUrl()): boolean {
  const claims = idTokenClaims(idToken);
  if (!claims) return false;
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  return claims.iss === issuer && audience.includes(CLIENT_ID) && claims.nonce === nonce;
}

/** Back from Accounts (`/auth/callback?code=...&state=...`): the code traded for the pass. */
export async function finishSignIn(query: URLSearchParams): Promise<SignInResult> {
  const trip = takeTrip(query.get("state"));
  if (!trip) return { ok: false, failure: "lost" };
  const code = query.get("code");
  if (!code || query.get("error")) return { ok: false, failure: "refused" };

  let answer: Response;
  try {
    answer = await fetch(`${accountsUrl()}/token`, {
      method: "POST",
      // A plain form: no preflight, and Accounts lets this origin read every answer.
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: callbackUrl(),
        client_id: CLIENT_ID,
        code_verifier: trip.verifier,
      }),
    });
  } catch {
    return { ok: false, failure: "unreachable" };
  }
  if (answer.status >= 500) return { ok: false, failure: "unreachable" };
  const body = (await answer.json().catch(() => null)) as { access_token?: unknown; id_token?: unknown } | null;
  if (!answer.ok || typeof body?.access_token !== "string" || !idTokenFits(body.id_token, trip.nonce)) {
    return { ok: false, failure: "refused" };
  }
  return { ok: true, pass: body.access_token, next: trip.next };
}
