import { cp, readdir, rm } from "node:fs/promises";
import { WEBSITE as SITE, termsUpdated } from "@/lib/legal";
import { FORMAT_LOCALE, type Locale } from "@/lib/i18n/locale";
import { LEGAL_EMAIL, PRIVACY, TERMS } from "@/lib/i18n/legal-text";
import { messages } from "@/lib/i18n/messages";
import { ZH } from "../website/zh-hans";

const PAGES = ["index.html", "offers.html", "services.html"];
const LEGAL_PAGES = { terms: TERMS, privacy: PRIVACY };
const bundles = [
  { entry: "website/motion.ts", name: "journal-motion.js", format: "esm" },
  /* Classic blocking <head> script, so it must not be an ES module. */
  { entry: "website/theme.ts", name: "theme.js", format: "iife" },
] as const;

for (const { entry, name, format } of bundles) {
  const result = await Bun.build({
    entrypoints: [entry],
    outdir: "website/generated",
    target: "browser",
    format,
    minify: true,
    naming: name,
  });

  if (!result.success) {
    console.error(result.logs);
    process.exit(1);
  }

  console.log(`${name}: ${(result.outputs[0]!.size / 1024).toFixed(1)} KB`);
}
await cp("src/frontend/assets/fonts", "website/generated/fonts", { recursive: true });
for (const name of ["fonts.css", "fonts-zh.css"]) {
  const css = await Bun.file(`src/frontend/styles/${name}`).text();
  await Bun.write(`website/generated/${name}`, css.replaceAll("../assets/fonts/", "./fonts/"));
}

/** Collapse source formatting so the same sentence always compares equal. */
const squash = (text: string) => text.replace(/\s+/g, " ").trim();

/** Text that reads the same in both languages: names, addresses and numbers. */
const NAMES =
  /Hushkeibo|Custos|NightfuryEquinn|English|简体中文|Ko-fi|GitHub Sponsors|\S+@\S+|https?:\S+|[\d.]+/g;

/**
 * Translate one English page. Every visible string must carry a `data-i18n` key (or
 * `data-i18n-<attribute>`) that `website/zh-hans.ts` translates; anything else fails the build.
 */
function translatePage(page: string, html: string, extra: Record<string, string> = {}): string {
  const problems: string[] = [];
  const texts = { ...ZH.text, ...extra };
  const used = (key: string) => {
    if (!texts[key]) problems.push(`no translation for "${key}"`);

    return texts[key] ?? "";
  };
  const local = (url: string) => !/^(?:[a-z]+:|#|\/)/.test(url);
  /* English sentence → Chinese, collected from the page so the structured data can reuse it. */
  const sentences = new Map(Object.entries(ZH.structured));
  for (const [, key, text] of html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g))
    sentences.set(squash(text!.replaceAll("&amp;", "&")), texts[key!] ?? "");

  /** Translate every sentence in the structured data; names and addresses pass through. */
  const structured = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(structured);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) =>
          key.startsWith("@") && key !== "@graph"
            ? [key, item]
            : key === "inLanguage" && item === "en"
              ? [key, "zh-Hans"]
              : key === "item"
                ? [key, String(item).replace(SITE, `${SITE}zh-hans/`)]
                : [key, structured(item)],
        ),
      );
    if (typeof value !== "string" || !squash(value.replace(NAMES, "")).includes(" ")) return value;
    const text = sentences.get(squash(value));
    if (!text) problems.push(`structured data: "${value}"`);

    return text;
  };

  const path = page === "index.html" ? "" : page;
  let depth = 0;
  let json = "";
  const result = new HTMLRewriter()
    .on("*", {
      element(element) {
        const key = element.getAttribute("data-i18n");
        for (const [name, value] of [...element.attributes]) {
          const target = /^data-i18n-(.+)/.exec(name)?.[1];
          if (target) element.setAttribute(target, used(value));
          else if (/^(?:alt|aria-label|title|placeholder)$/.test(name) && value)
            if (!element.hasAttribute(`data-i18n-${name}`)) problems.push(`${name}="${value}"`);
          if (name.startsWith("data-i18n")) element.removeAttribute(name);
        }
        if (key) {
          element.setInnerContent(used(key), { html: true });
          if (element.canHaveContent) {
            depth++;
            element.onEndTag(() => void depth--);
          }
        }
        if (element.tagName === "html") element.setAttribute("lang", "zh-Hans");
      },
      text({ text }) {
        if (!depth && /[a-z]{2}/i.test(text.replace(NAMES, "")))
          problems.push(`text without data-i18n: "${squash(text)}"`);
      },
    })
    .on("script[type='application/ld+json']", {
      element: () => void depth++,
      text(chunk) {
        json += chunk.text;
        if (chunk.lastInTextNode) {
          depth--;
          chunk.replace(`\n${JSON.stringify(structured(JSON.parse(json)))}\n`, { html: true });
        } else chunk.remove();
      },
    })
    .on("link[href], script[src], img[src]", {
      element(element) {
        const name = element.tagName === "link" ? "href" : "src";
        const url = element.getAttribute(name)!;
        if (local(url)) element.setAttribute(name, `../${url.replace("-en-", "-zh-hans-")}`);
        if (element.getAttribute("rel") === "canonical")
          element.setAttribute("href", `${SITE}zh-hans/${path}`);
      },
    })
    .on("meta[property='og:url']", {
      element: (element) => void element.setAttribute("content", `${SITE}zh-hans/${path}`),
    })
    .on("meta[property='og:locale']", {
      element: (element) => void element.setAttribute("content", "zh_MY"),
    })
    .on("meta[property='og:locale:alternate']", {
      element: (element) => void element.setAttribute("content", "en_MY"),
    })
    .on("meta[property='og:image'], meta[name='twitter:image']", {
      element: (element) => void element.setAttribute("content", `${SITE}og-image-zh-hans.png`),
    })
    .on("a[href^='https://hushkeiboapp.']", {
      element: (element) =>
        void element.setAttribute(
          "href",
          element.getAttribute("href")!.replace("lang=en", "lang=zh-Hans"),
        ),
    })
    .on(".langs a", {
      element(element) {
        const english = element.getAttribute("hreflang") === "en";
        element.setAttribute("href", english ? `../${path}` : page);
        if (english) element.removeAttribute("aria-current");
        else element.setAttribute("aria-current", "true");
      },
    })
    .transform(html);

  if (problems.length) {
    console.error(`${page} is not fully translated:\n  ${[...new Set(problems)].join("\n  ")}`);
    process.exit(1);
  }

  return result;
}

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** One legal document as the texts its page needs, already safe to insert as HTML. */
function legalTexts(doc: typeof TERMS, locale: Locale) {
  const { title, description, lead, sections } = doc[locale];
  const updated = messages["legal.updated"][locale === "en" ? 0 : 1];
  const paragraph = (text: string) =>
    `<p>${escape(text).replace(/&lt;a&gt;(.*?)&lt;\/a&gt;/g, `<a href="mailto:${LEGAL_EMAIL}">$1</a>`)}</p>`;

  return {
    name: title,
    title: escape(title),
    description: escape(description),
    updated: updated.replace("{TERMS_UPDATED}", termsUpdated(FORMAT_LOCALE[locale])),
    body:
      paragraph(lead) +
      sections.map(([heading, body]) => `<h2>${escape(heading)}</h2>${paragraph(body)}`).join(""),
  };
}

await rm("website/zh-hans", { recursive: true, force: true });
for (const page of PAGES)
  await Bun.write(
    `website/zh-hans/${page}`,
    translatePage(page, await Bun.file(`website/${page}`).text()),
  );

const shell = await Bun.file("website/legal.html").text();
for (const [page, doc] of Object.entries(LEGAL_PAGES)) {
  const en: Record<string, string> = { page, ...legalTexts(doc, "en") };
  const zh = legalTexts(doc, "zh-Hans");
  const html = shell
    .replace(/<!-- Shell .*?-->\n/s, "")
    .replace(/\{\{(\w+)\}\}/g, (_slot, name: string) => en[name]!)
    .replace(
      new RegExp(`(<a[^>]*href="${page}\\.html")(?=\\s+data-i18n="menu)`, "g"),
      '$1 aria-current="page"',
    );
  await Bun.write(`website/${page}.html`, html);
  await Bun.write(
    `website/zh-hans/${page}.html`,
    translatePage(`${page}.html`, html, {
      "legal.title": `${zh.title} | Hushkeibo`,
      "legal.description": zh.description,
      "legal.heading": zh.title,
      "legal.updated": zh.updated,
      "legal.body": zh.body,
    }),
  );
}
console.log(`zh-hans/: ${(await readdir("website/zh-hans")).join(", ")}`);
