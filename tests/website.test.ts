import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { APP_VERSION } from "../src/lib/version";

const PAGES = ["index.html", "offers.html", "services.html"];
await Bun.$`bun scripts/build-website.ts`.quiet();
const files = [...PAGES, ...PAGES.map((page) => `zh-hans/${page}`)];
const html = Object.fromEntries(
  await Promise.all(
    files.map(
      async (file) =>
        [file, (await Bun.file(`website/${file}`).text()).replace(/\s+/g, " ")] as const,
    ),
  ),
);

/** Every value of one attribute in a page. */
const values = (file: string, name: string) =>
  [...html[file]!.matchAll(new RegExp(`\\s${name}="([^"]*)"`, "g"))].map((match) => match[1]!);

test("the build writes the three Chinese pages", () => {
  expect(readdirSync("website/zh-hans").sort()).toEqual(PAGES);
});

test.each(files)("%s: every local link, image and anchor resolves", async (file) => {
  const broken: string[] = [];
  for (const url of [...values(file, "href"), ...values(file, "src")]) {
    if (/^(?:https?:|mailto:)/.test(url)) continue;
    const { pathname, hash } = new URL(url, `http://site/${file}`);
    const target = pathname.replace(/^\/|\/$/g, "").replace(/^(?:zh-hans)?$/, "$&/index.html");
    const path = target.replace(/^\//, "");
    if (!(await Bun.file(`website/${path}`).exists())) broken.push(url);
    if (hash && !html[path]!.includes(`id="${hash.slice(1)}"`)) broken.push(url);
  }
  expect(broken).toEqual([]);
});

test.each(PAGES)("%s: both languages share ids, amounts and outside links", (page) => {
  const zh = `zh-hans/${page}`;
  /** Money and prices that a reader can see, in order. */
  const amounts = (file: string) => html[file]!.match(/(?:RM |\$)[\d,]+(?:\.\d+)?/g) ?? [];
  /** Destinations outside the site, without the app's language choice. */
  const outside = (file: string) =>
    values(file, "href")
      .filter((url) => /^(?:https:\/\/(?!intro-)|mailto:)/.test(url))
      .map((url) => url.replace(/lang=.*/, ""));

  expect(values(zh, "id")).toEqual(values(page, "id"));
  expect(amounts(zh).sort()).toEqual(amounts(page).sort());
  expect(outside(zh)).toEqual(outside(page));
});

test.each(files)("%s: names its language, canonical address and alternatives", (file) => {
  const zh = file.startsWith("zh-hans/");
  const page = file.replace("zh-hans/", "").replace("index.html", "");
  const site = "https://intro-custos.nightfuryequinn.app/";

  const expected = [
    `<html lang="${zh ? "zh-Hans" : "en"}">`,
    `rel="canonical" href="${site}${zh ? "zh-hans/" : ""}${page}"`,
    `hreflang="zh-Hans" href="${site}zh-hans/${page}"`,
    `hreflang="en" href="${site}${page}"`,
    `app/?lang=${zh ? "zh-Hans" : "en"}"`,
  ];

  expect(expected.filter((text) => !html[file]!.includes(text))).toEqual([]);
});

test.each(files)("%s: has the music player at 35%, and its track is published", async (file) => {
  expect(html[file]!.match(/<div class="music".*?<\/div>/)?.[0]).toContain('value="35"');
  expect(await Bun.file("website/audio.mp3").exists()).toBe(true);
});

test.each(files)("%s: shows the current app version", (file) => {
  const versions = html[file]!.match(/(?<=v|"softwareVersion": ?")\d+\.\d+\.\d+/g) ?? [];

  expect(versions.length).toBeGreaterThan(0);
  expect([...new Set(versions)]).toEqual([APP_VERSION]);
});
