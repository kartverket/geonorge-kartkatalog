import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { format } from "../src/lib/i18n/dictionary.ts";
import { isLocale, localizedPath, withLocale } from "../src/lib/i18n/index.ts";
import { getProductTypeString } from "../src/lib/productType.ts";

test("locale paths retain route and change only the leading language", () => {
  assert.equal(localizedPath("en", "/"), "/en");
  assert.equal(
    localizedPath("en", "/metadata/123/dekningskart"),
    "/en/metadata/123/dekningskart",
  );
  assert.equal(withLocale("/no/metadata/123", "en"), "/en/metadata/123");
  assert.equal(withLocale("/en", "no"), "/no");
  assert.equal(withLocale("/metadata/123", "no"), "/no/metadata/123");
  assert.equal(isLocale("en"), true);
  assert.equal(isLocale("fr"), false);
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
    format(en.searchResults.showingCountPlural, { shown: 3, total: 25 }),
    "Showing 3 of 25 results",
  );
});

test("access labels and product types use hierarchy codes", async () => {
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

  for (const [type, norwegian, english, state, noAccess, enAccess] of [
    [
      "dataset",
      "Datasett",
      "Dataset",
      "open",
      "Åpent datasett",
      "Open dataset",
    ],
    [
      "series",
      "Datasettserie",
      "Dataset series",
      "restricted",
      "Begrenset datasettserie",
      "Restricted dataset series",
    ],
    [
      "service",
      "Tjeneste",
      "Service",
      "protected",
      "Beskyttet tjeneste",
      "Protected service",
    ],
    [
      "servicelayer",
      "Tjenestelag",
      "Service layer",
      "open",
      "Åpent tjenestelag",
      "Open service layer",
    ],
    [
      "software",
      "Applikasjon",
      "Application",
      "protected",
      "Beskyttet applikasjon",
      "Protected application",
    ],
  ]) {
    assert.equal(getProductTypeString(type, no.productTypes), norwegian);
    assert.equal(getProductTypeString(type, en.productTypes), english);
    assert.equal(no.accessState[type][state], noAccess);
    assert.equal(en.accessState[type][state], enAccess);
  }

  assert.equal(
    getProductTypeString("dimensionGroup", en.productTypes),
    "Product",
  );
  assert.equal(
    getProductTypeString("Dataset series", no.productTypes),
    "Produkt",
  );
  assert.equal(no.accessState.access.open, "Åpen tilgang");
  assert.equal(en.accessState.access.open, "Open access");
});
