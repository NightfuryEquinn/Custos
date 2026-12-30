import { readFileSync } from "node:fs";
import { afterEach, expect, test } from "bun:test";
import {
  buildBackupPlain,
  decryptBackup,
  encryptBackup,
  parseBackupFile,
} from "@/frontend/auth/lib/encrypted-backup";
import { encryptJson } from "@/frontend/lib/crypto/e2ee";
import { adoptOldSettings } from "@/frontend/lib/old-name";

/*
 * The app was called Custos, and Sched Ledger before that. The first group decides encryption
 * keys and must never change. The rest is how data saved under the old names still opens.
 */
const FROZEN: Record<string, string[]> = {
  "src/frontend/lib/crypto/e2ee.ts": [
    '"Custos data encryption key v1"',
    '"Sched Ledger data encryption key v1"',
    '"ledger-e2ee-aes-gcm-v1"',
    '"ledger-e2ee-series-hmac-v1"',
  ],
  "src/frontend/auth/lib/biometric.ts": [
    '["hushkeibo-biometric-v1", "custos-biometric-v1", "sched-ledger-biometric-v1"]',
    '"ledger:biometric:v1"',
  ],
  "src/frontend/lib/old-name.ts": ['"custos-cache"', '"custos:"', '"custos.nightfuryequinn.app"'],
  "public/sw.js": ["custos)-shell-"],
  "src/lib/auth-message.ts": ['"Custos wants you to sign in with your Web3 identity."'],
};

test("names that keys and stored data depend on are unchanged", () => {
  for (const [file, names] of Object.entries(FROZEN)) {
    const source = readFileSync(file, "utf8");
    for (const name of names) expect(source).toContain(name);
  }
});

test("backups made under every name the app has had still open", async () => {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, [
    "encrypt",
    "decrypt",
  ]);
  const plain = buildBackupPlain({
    address: "0xabc",
    wallets: [],
    categories: [],
    expenses: [],
    events: [],
    todoLists: [],
  });

  expect((await encryptBackup(key, plain)).format).toBe("hushkeibo-backup");
  for (const format of ["hushkeibo-backup", "custos-backup", "sched-ledger-backup"]) {
    const payload = await encryptJson(key, { ...plain, format });
    const file = parseBackupFile(JSON.stringify({ ...plain, format, payload }));
    expect((await decryptBackup(key, file)).address).toBe("0xabc");
  }
  expect(() => parseBackupFile(JSON.stringify({ ...plain, format: "x", payload: "" }))).toThrow();
});

const realStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
afterEach(() => {
  if (realStorage) Object.defineProperty(globalThis, "localStorage", realStorage);
  else Reflect.deleteProperty(globalThis, "localStorage");
});

test("saved settings move to their new names and never replace newer ones", () => {
  const data: Record<string, string> = {
    "custos:key-generation:v1": '{"0xabc":"custos"}',
    "custos:month:0xabc": "2026-11",
    "hushkeibo:month:0xabc": "2026-12",
    "ledger:session": "0xabc",
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: Object.defineProperties(data, {
      getItem: { value: (key: string) => data[key] ?? null },
      setItem: { value: (key: string, value: string) => void (data[key] = value) },
      removeItem: { value: (key: string) => void delete data[key] },
    }),
  });

  adoptOldSettings();

  expect({ ...data }).toEqual({
    "hushkeibo:key-generation:v1": '{"0xabc":"current"}',
    "hushkeibo:month:0xabc": "2026-12",
    "ledger:session": "0xabc",
  });
});
