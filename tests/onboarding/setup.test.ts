/**
 * Sign in, sign up and setup (owner, 2026-09-28): Shopify-like pages, with a sample shop that
 * becomes the owner's own as they answer. Five questions; the shop is made after the second.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

import bn from "../../messages/bn.json";
import en from "../../messages/en.json";
import {
  SHOP_KINDS,
  STORE_TYPE_BY_KIND,
  SUGGESTED_PALETTE,
  heroPhoto,
  kindFromStoreType,
  productPhoto,
} from "@/components/shop-preview/samples";
import { normalizeBdMobile } from "@/lib/bd-mobile";
import { needsSetup, pathAfterSignIn, resolvePostAuthPath, type MeForRouting } from "@/lib/subscription-access";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function keys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    keys(v, prefix ? `${prefix}.${k}` : k)
  );
}

describe("the sample shop", () => {
  test("every kind has its photo across the top and three products, on disk", () => {
    for (const kind of SHOP_KINDS) {
      for (const src of [heroPhoto(kind), productPhoto(kind, 1), productPhoto(kind, 2), productPhoto(kind, 3)]) {
        expect(fs.existsSync(path.join(ROOT, "public", src)), src).toBe(true);
      }
    }
  });

  test("every photo is credited", () => {
    const credits = read("src/components/shop-preview/PHOTO_CREDITS.md");
    for (const file of fs.readdirSync(path.join(ROOT, "public/onboarding"))) {
      expect(credits, file).toContain(`\`${file}\``);
    }
  });

  test("a kind saved as a store type reads back as that kind", () => {
    for (const kind of SHOP_KINDS) {
      expect(kindFromStoreType(STORE_TYPE_BY_KIND[kind])).toBe(kind);
    }
    expect(kindFromStoreType("Fashion and more")).toBeNull();
  });

  test("each kind's suggested look is one of the API's palettes", () => {
    const presets = path.resolve(ROOT, "../api-paperbase/engine/apps/theming/presets.py");
    if (!fs.existsSync(presets)) return;
    const palettes = [...fs.readFileSync(presets, "utf8").matchAll(/^ {4}"(\w+)": _palette\(/gm)].map((m) => m[1]);
    for (const kind of SHOP_KINDS) {
      expect(palettes, kind).toContain(SUGGESTED_PALETTE[kind]);
    }
  });
});

describe("the shop wall behind the pages on the way to and from Accounts", () => {
  test("they share one frame, so the wall never restarts between them", () => {
    expect(read("src/app/[locale]/(auth)/layout.tsx")).toContain("<AuthFrame>{children}</AuthFrame>");
    for (const page of ["login", "signup", "auth/callback", "auth/support", "team/invite"]) {
      expect(fs.existsSync(path.join(ROOT, "src/app/[locale]/(auth)", page, "page.tsx")), page).toBe(true);
    }
  });

  test("sign in and sign up go on to Accounts, sign-up as its own page", () => {
    expect(read("src/app/[locale]/(auth)/login/page.tsx")).toContain("<GoToAccounts />");
    expect(read("src/app/[locale]/(auth)/signup/page.tsx")).toContain('<GoToAccounts prompt="create" />');
  });

  test("the columns drift up and down, each once round a copy of itself", () => {
    const wall = read("src/components/auth/ShopWall.tsx");
    expect(wall).toContain("{[...tiles, ...tiles].map(");
    const css = read("src/app/globals.css");
    expect(css).toContain("@keyframes pb-wall-up {\n  from {\n    transform: translateY(0);\n  }\n  to {\n    transform: translateY(-50%);");
  });

  test("help links only to the address the deployment sets -- plain words until then", () => {
    expect(read("src/lib/platform-links.ts")).toContain("process.env.NEXT_PUBLIC_SUPPORT_URL");
    const frame = read("src/components/auth/AuthFrame.tsx");
    // Plain words until an address is set: never a link to nowhere.
    expect(frame).toContain('if (!href) return <span className="font-medium text-foreground">{children}</span>;');
    expect(frame).not.toMatch(/href="https?:\/\//);
  });

});

describe("the words, in both languages", () => {
  test("the way to and from Accounts, setup and the sample shop say everything in Bangla too", () => {
    for (const ns of ["toAccounts", "callback", "support", "wall", "inviteWall", "onboarding"] as const) {
      expect(keys(bn.auth[ns]).sort(), ns).toEqual(keys(en.auth[ns]).sort());
    }
    expect(keys(bn.shopPreview).sort()).toEqual(keys(en.shopPreview).sort());
    expect(keys(bn.dashboard.setupGuide).sort()).toEqual(keys(en.dashboard.setupGuide).sort());
  });

  test("the pages hold no English of their own", () => {
    for (const file of [
      "src/components/auth/GoToAccounts.tsx",
      "src/app/[locale]/(auth)/auth/callback/page.tsx",
      "src/app/[locale]/(auth)/auth/support/page.tsx",
      "src/components/auth/AuthFrame.tsx",
      "src/components/auth/ShopWall.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("useTranslations(");
      expect(source, file).not.toMatch(/>\s*(Welcome back|Create your account|Create a passkey|Sign in with a passkey)\s*</);
      expect(source, file).not.toMatch(/setError\("[A-Z]/);
    }
  });
});

describe("a phone number, as typed after +880", () => {
  test.each([
    ["1712345678", "01712345678"],
    ["01712345678", "01712345678"],
    ["1712-345678", "01712345678"],
    ["+880 1712 345678", "01712345678"],
    ["8801712345678", "01712345678"],
  ])("%s is kept as %s", (typed, kept) => {
    expect(normalizeBdMobile(typed)).toBe(kept);
  });

  test.each(["", "12345", "0271234567", "02712345678"])("%s is not a mobile number", (typed) => {
    expect(normalizeBdMobile(typed)).toBeNull();
  });
});

describe("where an owner goes after signing in", () => {
  const base: MeForRouting = {
    active_store_public_id: "str_1",
    latest_payment_status: null,
    subscription: { subscription_status: "ACTIVE", plan: null, plan_public_id: null, starts_at: null, ends_at: null },
  };

  test("no shop: setup", () => {
    expect(resolvePostAuthPath({ ...base, active_store_public_id: null, store: null })).toBe("/onboarding");
  });

  test("no shop, and an invite waiting: the invite, never setup", () => {
    // Owner, 2026-12-04: "an invited person is joining an existing shop".
    const invited = { ...base, active_store_public_id: null, store: null, waiting_invite: "ivt_1" };
    expect(resolvePostAuthPath(invited)).toBe("/team/invite?invite=ivt_1");
    expect(read("src/app/[locale]/(dashboard)/DashboardLayoutClient.tsx")).toContain("router.replace(postAuthPath);");
  });

  test("a sign-in finished in another browser starts again there, by itself", () => {
    // The sign-up email's link opened on a phone: Accounts signed them in, and this browser holds
    // no trip to finish.
    const page = read("src/app/[locale]/(auth)/auth/callback/page.tsx");
    expect(page).toContain('if (result.failure === "lost") router.replace("/login");');
  });

  test("a shop setup made and never finished: back to setup", () => {
    const me = { ...base, store: { public_id: "str_1", name: "Rupkotha", role: "Owner", setup_finished: false } };
    expect(resolvePostAuthPath(me)).toBe("/onboarding");
  });

  test("a finished shop, or a member of someone else's: the dashboard", () => {
    expect(resolvePostAuthPath({ ...base, store: { public_id: "str_1", name: "R", role: "Owner", setup_finished: true } })).toBe("/");
    expect(resolvePostAuthPath({ ...base, store: { public_id: "str_1", name: "R", role: "Packer" } })).toBe("/");
  });

  test("signed in at Accounts with the API away: the page that waits for it, not 'sign in again'", () => {
    // Found by hand, 2026-10-09: the callback said "That sign-in didn't finish" though Accounts had
    // signed them in, and signing in again only said it again.
    expect(pathAfterSignIn({ ok: true, path: "/", me: base })).toBe("/");
    expect(pathAfterSignIn({ ok: false, kind: "network_error" })).toBe("/server-unreachable");
    expect(pathAfterSignIn({ ok: false, kind: "fetch_error" })).toBeNull();
    expect(read("src/app/[locale]/(auth)/auth/callback/page.tsx")).toContain("pathAfterSignIn(await resolvePostAuthRoute())");
  });

  test("once Paperbase answers again, the waiting page loads the dashboard afresh", () => {
    // Found by hand, 2026-10-09: a move inside the page kept the profile's old "unreachable" error,
    // and the dashboard sent the person straight back -- every time the page asked, for good.
    const page = read("src/app/[locale]/server-unreachable/page.tsx");
    expect(page).toContain("window.location.replace(`/${locale}`)");
    expect(page).not.toContain("router.replace(");
  });

  test("no shop goes to setup whatever the plan: none, a trial or a paid one", () => {
    const noShop = { ...base, active_store_public_id: null, store: null };
    expect(needsSetup({ ...noShop, subscription: { ...base.subscription, subscription_status: "NONE" } })).toBe(true);
    expect(needsSetup({ ...noShop, subscription: { ...base.subscription, plan: "Essential" } })).toBe(true);
    expect(needsSetup({ ...base, store: { public_id: "str_1", name: "R", role: "Owner", setup_finished: false } })).toBe(true);
    expect(needsSetup({ ...base, store: { public_id: "str_1", name: "R", role: "Owner", setup_finished: true } })).toBe(false);
    expect(needsSetup({ ...base, store: { public_id: "str_1", name: "R", role: "Packer" } })).toBe(false);
  });

  test("the dashboard sends anyone setup is for back to it, on every page, before it asks for the shop", () => {
    // Found 2026-11-26: a new sign-up who came back to "/" opened the dashboard with no shop, and
    // every call said "You don't have permission"; the dashboard sent a person with no shop to
    // setup only once they had a paid Essential or Premium plan (the pay-first rule of 2026-04).
    const layout = read("src/app/[locale]/(dashboard)/DashboardLayoutClient.tsx");
    expect(layout).toContain("const setupPending = meReady && meProfile !== null && needsSetup(meProfile);");
    expect(layout).toContain("if (authBlocking || setupPending) {");
    expect(layout).not.toContain("shouldRedirectToOnboarding");
    expect(layout).not.toContain("isEligiblePlan");
  });
});

describe("setup", () => {
  const hook = read("src/app/[locale]/onboarding/useSetup.ts");

  test("makes the shop on the name step, saves each step on its own button, and finishes last", () => {
    expect(hook).toContain('api.post<CreatedStore>("store/", {');
    // The look goes live on its own Continue, not at the end (owner, 2026-09-29).
    expect(hook).toContain('await api.post("store/setup/look/", { palette: chosenPalette });');
    expect(read("src/app/[locale]/onboarding/page.tsx")).toContain("look: () => void setup.continueFromLook(),");
    // Finish saves how shoppers reach the shop, then only says setup is done.
    expect(hook).toContain('await atLeast(api.post("store/setup/finish/"));');
    expect(hook.indexOf("saveBranding({ phone: mobile, social_links: accounts })")).toBeLessThan(
      hook.indexOf('api.post("store/setup/finish/"')
    );
  });

  test("each step is the page's address, so a reload stays on it and Back goes back a step", () => {
    expect(hook).toContain('const urlStep = stepFrom(searchParams.get("step"));');
    expect(hook).toContain("if (next !== urlStep) router.push(stepHref(next));");
    // A step setup cannot be on yet is put right without adding to the history.
    expect(hook).toContain("else if (!reachable.includes(urlStep)) router.replace(stepHref(earliest));");
  });

  test("once the shop exists it is the record of every answer; the tab keeps only what came before it", () => {
    expect(hook).toContain('api.get<SetupAnswers>("store/setup/")');
    expect(hook).toContain('const DRAFT_KEY = "pb_setup_draft_v1";');
    expect(hook).toContain("return draft && draft.user === user ? draft : null;");
    expect(hook).toContain("writeDraft(null); // the shop is the record now");
    const draftType = hook.slice(hook.indexOf("type Draft = {"), hook.indexOf("};", hook.indexOf("type Draft = {")));
    for (const later of ["palette", "phone", "whatsapp", "facebook"]) expect(draftType).not.toContain(later);
  });

  test("the end has its own address, and a reload of it stays there", () => {
    expect(hook).toContain('query: { step: "done"');
    const layout = read("src/app/[locale]/onboarding/layout.tsx");
    expect(layout).toContain("!isAddMode && !arrivedAtDone");
    // Read on arrival only: the gate must not run again when Finish moves the address there.
    expect(layout).toContain('const [arrivedAtDone] = useState(() => searchParams.get("step") === "done");');
  });

  test("offers a domain the owner has only where the Domains settings are on", () => {
    expect(hook).toContain('export const DOMAINS_ENABLED = process.env.NEXT_PUBLIC_DOMAINS_ENABLED === "1";');
    expect(read("src/app/[locale]/onboarding/steps.tsx")).toContain("{DOMAINS_ENABLED ? (");
  });

  test("the setup guide sits at the top of the home page", () => {
    expect(read("src/app/[locale]/(dashboard)/page.tsx")).toContain("<HomeSetupGuide />");
  });

  test("moves with CSS only, and not at all for someone who asked for less motion", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@media (prefers-reduced-motion: reduce) {\n  .pb-motion,");
    const pkg = JSON.parse(read("package.json")) as { dependencies?: Record<string, string> };
    for (const lib of ["framer-motion", "motion", "gsap"]) {
      expect(pkg.dependencies ?? {}, lib).not.toHaveProperty(lib);
    }
  });
});
