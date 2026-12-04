/**
 * Chrome strings for the notices bell and panel. A key missing in one language
 * renders the raw key to the merchant.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import bn from "../../messages/bn.json";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const enNs = (en as Record<string, any>).notices as Record<string, string> | undefined;
const bnNs = (bn as Record<string, any>).notices as Record<string, string> | undefined;

const SOURCES = [
  "src/components/notices/NoticesBell.tsx",
  "src/components/notices/NoticesPanel.tsx",
].map((rel) => fs.readFileSync(path.join(ROOT, rel), "utf8"));

describe("notices messages", () => {
  it("has every key in English and Bangla, non-empty and translated", () => {
    expect(enNs).toBeDefined();
    expect(bnNs).toBeDefined();
    for (const key of Object.keys(enNs ?? {})) {
      expect(enNs?.[key]?.trim(), `en notices.${key}`).toBeTruthy();
      expect(bnNs?.[key]?.trim(), `bn notices.${key}`).toBeTruthy();
      expect(bnNs?.[key], `bn notices.${key} is untranslated`).not.toBe(enNs?.[key]);
    }
  });

  it("has no keys in one language that the other lacks", () => {
    expect(Object.keys(bnNs ?? {}).sort()).toEqual(Object.keys(enNs ?? {}).sort());
  });

  it("every notices key the components ask for exists in both languages", () => {
    const used = new Set<string>();
    for (const text of SOURCES) {
      for (const m of text.matchAll(/\btNotices\(\s*"(\w+)"/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(5);
    expect([...used].filter((k) => !(k in (enNs ?? {})))).toEqual([]);
    expect([...used].filter((k) => !(k in (bnNs ?? {})))).toEqual([]);
  });
});
