import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { format } from "../src/lib/i18n/dictionary.ts";
import {
  isLocale,
  localizedPath,
  matchAcceptLanguage,
  withLocale,
} from "../src/lib/i18n/index.ts";

test("locale negotiation respects quality, language variants and fallback", () => {
  assert.equal(matchAcceptLanguage("en-US,en;q=0.8,nb;q=0.5"), "en");
  assert.equal(matchAcceptLanguage("en;q=0.2,nn-NO;q=0.9"), "no");
  assert.equal(matchAcceptLanguage("en;q=0,fr;q=1"), "no");
  assert.equal(matchAcceptLanguage("fr,nb;q=0.5"), "no");
  assert.equal(matchAcceptLanguage(null), "no");
  assert.equal(isLocale("en"), true);
  assert.equal(isLocale("fr"), false);
});

test("locale paths retain route and change only the leading language", () => {
  assert.equal(localizedPath("en", "/"), "/en");
  assert.equal(
    localizedPath("en", "/metadata/123/dekningskart"),
    "/en/metadata/123/dekningskart",
  );
  assert.equal(withLocale("/no/metadata/123", "en"), "/en/metadata/123");
  assert.equal(withLocale("/en", "no"), "/no");
  assert.equal(withLocale("/metadata/123", "no"), "/no/metadata/123");
});

test("English dictionary has the same keys and interpolation placeholders", async () => {
  const [no, en] = await Promise.all(
    ["no", "en"].map(async (locale) =>
      JSON.parse(
        await readFile(
          new URL(
            `../src/app/[lang]/dictionaries/${locale}.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      ),
    ),
  );
  const entries = (value, prefix = "") =>
    Object.entries(value).flatMap(([key, child]) => {
      const path = `${prefix}${key}`;
      return typeof child === "string"
        ? [[path, child]]
        : entries(child, `${path}.`);
    });
  const noEntries = Object.fromEntries(entries(no));
  const enEntries = Object.fromEntries(entries(en));
  assert.deepEqual(
    Object.keys(enEntries).sort(),
    Object.keys(noEntries).sort(),
  );
  for (const [key, value] of Object.entries(noEntries)) {
    const placeholders = (text) =>
      [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    assert.deepEqual(placeholders(enEntries[key]), placeholders(value), key);
  }
  assert.equal(
    format(en.searchResults.showingCount, { shown: 3, total: 25 }),
    "Showing 3 of 25 results",
  );
});
