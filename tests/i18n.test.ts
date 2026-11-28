import { lang, messages, t } from "../src/i18n";
import { assert, describe, it } from "./harness";

const placeholders = (text: string) =>
  (text.match(/\{(\w+)\}/g) ?? []).sort().join(",");

describe("i18n", () => {
  it("English and Ukrainian have exactly the same keys", () => {
    assert.deepEqual(Object.keys(messages.uk).sort(), Object.keys(messages.en).sort());
  });

  it("no translation is empty", () => {
    for (const code of ["en", "uk"] as const) {
      for (const [key, text] of Object.entries(messages[code])) {
        assert.ok(text.trim().length > 0, `${code}.${key} is empty`);
      }
    }
  });

  it("both languages use the same {placeholders} in every message", () => {
    for (const key of Object.keys(messages.en) as (keyof typeof messages.en)[]) {
      assert.equal(placeholders(messages.uk[key]), placeholders(messages.en[key]), key);
    }
  });

  it("Ukrainian is really translated (Cyrillic) except for the title-like words", () => {
    const cyrillic = /[А-Яа-яІіЇїЄєҐґ]/;
    const untranslated = (Object.keys(messages.uk) as (keyof typeof messages.uk)[]).filter(
      (key) => !cyrillic.test(messages.uk[key])
    );

    assert.deepEqual(untranslated, [], "messages without any Cyrillic letters");
  });

  it("the page language is one we have", () => {
    assert.ok(lang === "en" || lang === "uk");
  });

  it("t() fills in placeholders with strings and numbers", () => {
    const text = t("slimes", { killed: 2, total: 5 });

    assert.ok(text.includes("2") && text.includes("5"), text);
    assert.ok(!text.includes("{"), text);
  });

  it("t() leaves a placeholder alone when no value is given", () => {
    assert.ok(t("level").includes("{n}"));
  });

  it("t() fills every occurrence and accepts 0", () => {
    assert.ok(t("seconds", { n: 0 }).includes("0"));
    assert.ok(!t("seconds", { n: 0 }).includes("{n}"));
  });

  it("t() returns text for every key", () => {
    for (const key of Object.keys(messages.en) as (keyof typeof messages.en)[]) {
      assert.equal(t(key), messages[lang][key].replace(/\{(\w+)\}/g, (m) => m));
    }
  });
});
