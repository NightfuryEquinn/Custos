import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";

/*
 * These names were chosen when the app was called Custos (or Sched Ledger before that). They
 * decide encryption keys and where data is stored, so a rename must never touch them.
 */
const FROZEN: Record<string, string[]> = {
  "src/frontend/lib/crypto/e2ee.ts": [
    '"Custos data encryption key v1"',
    '"Sched Ledger data encryption key v1"',
    '"ledger-e2ee-aes-gcm-v1"',
    '"ledger-e2ee-series-hmac-v1"',
  ],
  "src/frontend/auth/lib/biometric.ts": ['"custos-biometric-v1"', '"ledger:biometric:v1"'],
  "src/frontend/auth/lib/encrypted-backup.ts": ['"custos-backup"'],
  "src/frontend/lib/crypto/key-generation.ts": ['"custos:key-generation:v1"', '"custos"'],
  "src/frontend/lib/pwa/idb.ts": ['"custos-cache"'],
  "public/sw.js": ['"custos-shell-"'],
  "src/lib/auth-message.ts": ['"Custos wants you to sign in with your Web3 identity."'],
};

test("names that keys and stored data depend on are unchanged", () => {
  for (const [file, names] of Object.entries(FROZEN)) {
    const source = readFileSync(file, "utf8");
    for (const name of names) expect(source).toContain(name);
  }
});
