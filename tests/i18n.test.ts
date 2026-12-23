import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { apiErrorText, translate, type MessageKey } from "../src/lib/i18n";
import { API_ERRORS_ZH } from "../src/lib/i18n/messages/api-errors";
import { messages } from "../src/lib/i18n/messages";

const html = (await Bun.file("src/index.html").text()).replaceAll("\r\n", "\n");
const bootScript = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;

/** Run the inline boot script against a fake browser and return what it did. */
function boot(href: string, saved: string | null, languages: string[]) {
  const store = new Map(saved ? [["ledger:lang", saved]] : []);
  const root = { lang: "en", style: {}, setAttribute() {} };
  let address = href;
  new Function(
    "document",
    "localStorage",
    "navigator",
    "location",
    "history",
    "window",
    bootScript,
  )(
    { documentElement: root },
    {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
    { languages },
    { href },
    { state: null, replaceState: (_s: unknown, _t: string, url: URL) => (address = String(url)) },
    { matchMedia: () => ({ matches: false }) },
  );

  return { lang: root.lang, address, saved: store.get("ledger:lang") };
}

test("the CSP allows exactly the inline boot script", async () => {
  const hash = createHash("sha256").update(bootScript).digest("base64");

  expect(await Bun.file("vercel.json").text()).toContain(`'sha256-${hash}'`);
});

test("language resolves from the query, then the saved choice, then the browser, then English", () => {
  const app = "https://app.test/";
  expect(boot(`${app}?lang=zh-Hans`, "en", ["en-MY"]).lang).toBe("zh-Hans");
  expect(boot(`${app}?lang=en`, "zh-Hans", ["zh-CN"])).toMatchObject({ lang: "en", saved: "en" });
  expect(boot(app, "zh-Hans", ["en-MY"]).lang).toBe("zh-Hans");
  expect(boot(app, null, ["fr", "zh-CN", "en"]).lang).toBe("zh-Hans");
  expect(boot(app, null, ["zh-Hans-MY"])).toMatchObject({ lang: "zh-Hans", saved: undefined });
  expect(boot(app, null, ["zh-TW", "fr"]).lang).toBe("en");
  expect(boot(`${app}?lang=klingon`, "zh-Hans", ["en"]).lang).toBe("zh-Hans");
  expect(boot(app, "nonsense", []).lang).toBe("en");
});

test("the language parameter is consumed without touching the rest of the address", () => {
  expect(boot("https://app.test/?a=1&lang=zh-Hans&b=2#budgets", null, []).address).toBe(
    "https://app.test/?a=1&b=2#budgets",
  );
});

test("both catalogs are complete and use the same placeholders", () => {
  const names = (text: string) =>
    [...new Set([...text.matchAll(/\{(\w+)/g)].map((match) => match[1]))].sort();
  const tags = (text: string) => [...text.matchAll(/<(\w+)>/g)].map((match) => match[1]).sort();
  for (const [key, [en, zh]] of Object.entries(messages)) {
    expect([key, en.trim(), zh.trim()]).not.toContain("");
    expect([key, tags(zh)]).toEqual([key, tags(en)]);
    /* A plural slot such as {n#item|items} may drop out in Chinese, but no name may be invented. */
    const counted = new Set([...en.matchAll(/\{(\w+)#/g)].map((match) => match[1]));
    const bare = new Set([...en.matchAll(/\{(\w+)\}/g)].map((match) => match[1]));
    for (const name of names(zh))
      expect([key, names(en)]).toEqual([key, expect.arrayContaining([name])]);
    for (const name of bare)
      expect([key, names(zh)]).toEqual([key, expect.arrayContaining([name])]);
    for (const name of counted)
      expect([key, names(en)]).toEqual([key, expect.arrayContaining([name])]);
  }
});

test("messages interpolate values and plurals", () => {
  const spanned = { day: 2, total: 4 };
  expect(translate("en", "time.dayOf", spanned)).toBe("Day 2 of 4");
  expect(translate("zh-Hans", "time.dayOf", spanned)).toBe("第 2 天，共 4 天");
});

test("every known API error has a translation", async () => {
  const thrown = new Set<string>();
  for await (const file of new Bun.Glob("src/{api,schemas}/**/*.ts").scan("."))
    for (const [, text] of (await Bun.file(file).text()).matchAll(
      /(?:notFound|badRequest|unauthorized|forbidden|conflict|tooManyRequests)\(\s*"([^"]+)"/g,
    ))
      thrown.add(text!);
  expect([...thrown].filter((text) => !API_ERRORS_ZH[text])).toEqual([]);
});

test("the bundled Chinese faces cover every character in the interface", async () => {
  const css = await Bun.file("src/frontend/styles/fonts-zh.css").text();
  const range = /unicode-range:([^;]+);/.exec(css)![1]!;
  const spans = [...range.matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/g)].map(([, from, to]) => [
    parseInt(from!, 16),
    parseInt(to ?? from!, 16),
  ]);
  const copy = Object.keys(messages)
    .map((key): string => messages[key as MessageKey][1])
    .concat(Object.values(API_ERRORS_ZH))
    .join("");
  const missing = [...new Set(copy.match(/[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/g))].filter(
    (char) =>
      !spans.some(([from, to]) => char.codePointAt(0)! >= from! && char.codePointAt(0)! <= to!),
  );
  expect(missing).toEqual([]);
});

test("every slot in every message is well formed", () => {
  const broken = Object.entries(messages).filter(([, texts]) =>
    texts.some((text) => /[{}]/.test(text.replace(/\{\w+(?:#[^|{}]*\|[^{}]*)?\}/g, ""))),
  );

  expect(broken).toEqual([]);
});

test("a rejected field shows a sentence, not an object", () => {
  expect(apiErrorText({ name: "ZodError" })).toBe(messages["error.request"][0]);
  expect(apiErrorText("Session required. Sign in again.")).toBe("Session required. Sign in again.");
});
