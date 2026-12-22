import { RELEASE_NOTES } from "@/frontend/lib/whats-new/release-notes";
import { RELEASE_NOTES_ZH } from "@/frontend/lib/whats-new/release-notes-zh";
import { TRANSPARENCY_ZH } from "@/lib/i18n/messages/transparency";
import { expect, test } from "bun:test";

test("every release note has a Chinese lead, title and body", () => {
  for (const { version, highlights } of RELEASE_NOTES) {
    const [lead, ...items] = RELEASE_NOTES_ZH[version] ?? [];

    expect(lead, version).toBeTruthy();
    expect(items.length, version).toBe(highlights.length);
  }
});

test("every stored-data note in Transparency has a Chinese translation", async () => {
  // The view registers a loader element when it loads. Outside a browser, stand-ins are enough.
  Object.assign(globalThis, {
    HTMLElement: globalThis.HTMLElement ?? class {},
    customElements: globalThis.customElements ?? { get: () => true, define: () => {} },
  });
  const { COLLECTIONS } = await import("@/frontend/views/Transparency");
  const missing = COLLECTIONS.flatMap(({ purpose, fields }) => [
    purpose,
    ...fields.flatMap(({ note }) => (note && note !== "YYYY-MM" ? [note] : [])),
  ]).filter((text) => !(text in TRANSPARENCY_ZH));

  expect(missing).toEqual([]);
});
