import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";

/* The files are spread into one object, so a repeated key silently replaces the earlier text. */
test("no message key is used in two files", async () => {
  const dir = `${import.meta.dir}/messages`;
  const files = readdirSync(dir).filter((name) => name !== "index.ts");
  const keys = (await Promise.all(files.map((name) => import(`${dir}/${name}`)))).flatMap(
    (module) => Object.values(module as Record<string, object>).flatMap(Object.keys),
  );
  expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
});
