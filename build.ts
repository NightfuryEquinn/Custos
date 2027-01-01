import { mkdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { APP_VERSION } from "./src/lib/version";

const root = process.cwd();
const outdir = path.join(root, "dist");
await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];

const frontend = await Bun.build({
  metafile: true,
  entrypoints,
  outdir,
  minify: true,
  target: "browser",
  sourcemap: false,
  splitting: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

// A separate same-origin worker keeps private search off the UI thread and in the offline shell.
const searchWorker = await Bun.build({
  entrypoints: ["src/frontend/lib/search/worker.ts"],
  outdir,
  naming: "search-worker.js",
  minify: true,
  target: "browser",
});
if (!searchWorker.success) throw new Error("Could not build search worker");

if (!frontend.success) {
  console.error(frontend.logs);
  process.exit(1);
}

for (const output of frontend.outputs) {
  console.log(` ${path.relative(root, output.path)}  ${(output.size / 1024).toFixed(1)} KB`);
}

/*
 * Bun's HTML bundler mis-references the entry chunk in the emitted <script src>
 * under splitting:true — it can point at an unrelated chunk instead of the real
 * entry-point, leaving the app unmounted (blank page) in production. Patch the
 * script tag to the actual entry-point chunk after the fact.
 */
const jsEntries = frontend.outputs.filter(
  (o) => o.kind === "entry-point" && o.path.endsWith(".js"),
);
const htmlEntries = frontend.outputs.filter(
  (o) => o.kind === "entry-point" && o.path.endsWith(".html"),
);
if (jsEntries.length !== 1 || htmlEntries.length !== 1) {
  console.error(
    `Expected exactly one JS entry-point and one HTML entry-point, got ${jsEntries.length} JS / ${htmlEntries.length} HTML`,
  );
  process.exit(1);
}
const entryChunkName = path.basename(jsEntries[0]!.path);
const htmlPath = htmlEntries[0]!.path;
const html = await Bun.file(htmlPath).text();
const patched = html.replace(/src="\.\/chunk-[^"]+\.js"/, `src="./${entryChunkName}"`);
if (patched === html && !html.includes(`src="./${entryChunkName}"`)) {
  console.error("Could not locate the entry <script src> to patch in index.html");
  process.exit(1);
}
await Bun.write(htmlPath, patched);

const apiDir = path.join(root, "api");
await mkdir(apiDir, { recursive: true });
await rm(path.join(apiDir, "handler.js"), { force: true });
await rm(path.join(apiDir, "vercel-api.js"), { force: true });

/* Embed the logo in the API bundle so Vercel serverless has no sidecar PNG. */
const logoBytes = await Bun.file(path.join(root, "src/frontend/assets/logo.png")).arrayBuffer();
const logoBase64 = Buffer.from(logoBytes).toString("base64");

const api = await Bun.build({
  entrypoints: ["./src/vercel-api.ts"],
  outdir: "./api",
  minify: true,
  target: "bun",
  define: {
    __EMAIL_LOGO_BASE64__: JSON.stringify(logoBase64),
  },
});

if (!api.success) {
  console.error(api.logs);
  process.exit(1);
}

await rename(path.join(apiDir, "vercel-api.js"), path.join(apiDir, "handler.js"));

const apiBundle = path.join(apiDir, "handler.js");
const { size } = await Bun.file(apiBundle).stat();
console.log(` ${path.relative(root, apiBundle)}  ${(size / 1024).toFixed(1)} KB`);
console.log(` embedded email logo  ${(logoBytes.byteLength / 1024).toFixed(1)} KB`);

/* Copy PWA assets (manifest + service worker) into dist. */
const publicDir = path.join(root, "public");
for await (const entry of new Bun.Glob("*").scan({ cwd: publicDir })) {
  const src = path.join(publicDir, entry);
  const dest = path.join(outdir, entry);
  if (entry === "sw.js") {
    /* Stamp the shell cache name with the release version so `activate`
       evicts the previous deploy's cache instead of growing the same
       never-changing cache forever (see public/sw.js). */
    const sw = await Bun.file(src).text();
    const stamped = sw.replaceAll("__SW_CACHE_VERSION__", APP_VERSION);
    if (stamped === sw) {
      console.error("Could not find __SW_CACHE_VERSION__ placeholder in sw.js");
      process.exit(1);
    }
    await Bun.write(dest, stamped);
  } else {
    await Bun.write(dest, Bun.file(src));
  }
  const st = await Bun.file(dest).stat();
  console.log(` ${path.relative(root, dest)}  ${(st.size / 1024).toFixed(1)} KB`);
}

/* Copy the SIL OFL license text alongside the extracted font files below
   (matches the convention already used by website/fonts/). */
const fontsSrcDir = path.join(root, "src/frontend/assets/fonts");
const fontsDestDir = path.join(outdir, "fonts");
await mkdir(fontsDestDir, { recursive: true });
for (const name of ["OFL.txt", "NOTICE.txt"]) {
  await Bun.write(path.join(fontsDestDir, name), Bun.file(path.join(fontsSrcDir, name)));
}

const fontFilename = (bytes: Uint8Array) => `font-${Bun.hash(bytes).toString(16)}.woff2`;
const offlineFonts = new Set<string>();
for await (const entry of new Bun.Glob("*.woff2").scan({ cwd: fontsSrcDir })) {
  const bytes = await Bun.file(path.join(fontsSrcDir, entry)).bytes();
  offlineFonts.add(`fonts/${fontFilename(bytes)}`);
}

/*
 * Un-inline the fonts CSS bundled it as base64.
 *
 * fonts.css references fonts by a *relative* url("../assets/fonts/...") —
 * that's required for `bun run dev` (src/index.ts's Bun.serve HTML import
 * has no equivalent to Bun.build's `external` option; a root-relative
 * `url("/fonts/...")` there fails outright — Bun resolves it against the
 * OS filesystem root, not the project, so it 404s trying to resolve
 * "C:\fonts\..." or "/fonts/..." at the filesystem level: "Could not
 * resolve"). But `Bun.build` (this file) has no `loader` override for CSS
 * url() either way — a relative path always gets base64-inlined, real file
 * or not. Rather than fight the bundler with a source-level workaround,
 * decode what it already inlined back into real files post-build: same
 * `fonts.css` works unmodified in both dev and prod, and this is the one
 * place a build-time-only rewrite is safe.
 *
 * Large faces (the Chinese ones) are not inlined: the bundler writes them next
 * to the CSS (Bun 1.3 links them unquoted). Those move into /fonts too, where the
 * offline shell expects them.
 */
const cssOutputs = frontend.outputs.filter((o) => o.path.endsWith(".css"));
let fontBytes = 0;
let fontCount = 0;
for (const cssOutput of cssOutputs) {
  const css = await Bun.file(cssOutput.path).text();
  const writes: Promise<unknown>[] = [];
  const rewritten = css.replace(
    /url\(data:font\/woff2;base64,([A-Za-z0-9+/=]+)\)/g,
    (_match, base64: string) => {
      const bytes = Buffer.from(base64, "base64");
      const filename = fontFilename(bytes);
      writes.push(Bun.write(path.join(fontsDestDir, filename), bytes));
      fontBytes += bytes.byteLength;
      fontCount++;
      return `url(/fonts/${filename})`;
    },
  );
  await Promise.all(writes);
  let linked = rewritten;
  for (const [url, name] of rewritten.matchAll(/url\(["']?\.\/([^"')]+\.woff2)["']?\)/g)) {
    const emitted = path.join(outdir, name!);
    const bytes = await Bun.file(emitted).bytes();
    const filename = fontFilename(bytes);
    await rename(emitted, path.join(fontsDestDir, filename));
    linked = linked.replaceAll(url, `url(/fonts/${filename})`);
    fontBytes += bytes.byteLength;
    fontCount++;
  }
  if (linked !== css) await Bun.write(cssOutput.path, linked);
}
console.log(
  ` ${path.relative(root, fontsDestDir)}/*  ${fontCount} font file(s), ${(fontBytes / 1024).toFixed(1)} KB extracted from CSS`,
);

/*
 * Everything the app can reach without drawing a diagram. Mermaid is two thirds of the code and only
 * Transparency's diagrams use it, so the worker saves its chunks when one is first opened instead.
 */
const { outputs } = frontend.metafile!;
const reachable = new Set<string>();
const queue = Object.keys(outputs).filter((name) => path.basename(name) === entryChunkName);
for (let name = queue.pop(); name; name = queue.pop()) {
  if (reachable.has(name) || /node_modules\/mermaid\//.test(outputs[name]?.entryPoint ?? ""))
    continue;
  reachable.add(name);
  for (const { path: next } of outputs[name]?.imports ?? [])
    queue.push(...Object.keys(outputs).filter((key) => path.basename(key) === path.basename(next)));
}
const shell = new Set([...reachable].map((name) => path.basename(name)));
const onDemand = new Set(
  Object.keys(outputs)
    .map((name) => path.basename(name))
    .filter((name) => name.endsWith(".js") && !shell.has(name)),
);
if (!onDemand.size) throw new Error("Could not tell the diagram code apart from the app");

// Precache every bundled face, so both interface languages work offline.
const shellAssets = [...new Bun.Glob("**/*").scanSync({ cwd: outdir })]
  .map((name) => name.replaceAll("\\", "/"))
  .filter((name) => (/\.(js|css|png)$/.test(name) && name !== "sw.js") || offlineFonts.has(name))
  .filter((name) => !onDemand.has(name))
  .map((name) => `/${name}`)
  .sort();
const missingFonts = [...offlineFonts].filter((name) => !shellAssets.includes(`/${name}`));
if (missingFonts.length) throw new Error(`Not available offline: ${missingFonts.join(", ")}`);
const shellVersion = `${APP_VERSION}-${Bun.hash(JSON.stringify(shellAssets)).toString(16)}`;
const workerPath = path.join(outdir, "sw.js");
const worker = await Bun.file(workerPath).text();
if (!worker.includes('"__SW_ASSETS__"'))
  throw new Error("Missing service-worker asset placeholder");
await Bun.write(
  workerPath,
  worker
    .replace(`hushkeibo-shell-${APP_VERSION}`, `hushkeibo-shell-${shellVersion}`)
    .replace('"__SW_ASSETS__"', shellAssets.map((asset) => JSON.stringify(asset)).join(",")),
);
